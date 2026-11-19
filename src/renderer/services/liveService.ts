import { reactive } from 'vue';
import type { Pinia } from 'pinia';
import { DyClient } from '../utils/client';
import { getAudianceListApi, getGiftListApi } from '../api/commonApi';
import {
  base64ToBytes,
  checkCookieStatus,
  createDouyinDispatcher,
  parseWsParams,
  plog,
  resolveRoomInfo,
  startImFetch,
  writeCachedRoom,
} from '../utils/douyinStream';
import type { CachedRoom, DouyinDispatcher, ImFetchController } from '../utils/douyinStream';
import { emit, installFeatures } from './liveBus';
import type { LiveContext } from './liveBus';
import { useMITEInteractionStore } from '../store/miteInteraction';
import { useBroadcastRoomMessage } from '../store/broadcastRoomMessage';
import { useUserInfoStore } from '../store/userInfo';
import { useLivePlayers } from '../store/livePlayers';
import { useSettingsHikeStore } from '../store/settingsHike';
import { useMusicStore } from '../store/music';
import { CONNECT_STATUS } from '../utils';

/**
 * 常驻运行时：登录、连接、三路取流、消息归一化、游戏 WS、加班倒计时、
 * 子窗口广播、IPC 监听全部在这里，由 main.ts 安装一次，与路由/页面完全解耦。
 * 三个菜单页只是订阅 store 的视图，切页不影响任何取流与转发。
 */

export type ConnectStage = 'idle' | 'login' | 'init' | 'streaming' | 'failed';

export const liveState = reactive({
  stage: 'idle' as ConnectStage,
  isCounting: false,
  /** 抖音登录态展示：由 checkCookieStatus 同步，供首页展示 */
  douyinCookie: { loggedIn: false, count: 0 },
});

/** 刷新抖音登录态到 liveState，供首页展示；静默读取，不打日志 */
export async function refreshDouyinCookieStatus(): Promise<void> {
  const status = await checkCookieStatus(true);
  liveState.douyinCookie.loggedIn = Boolean(status?.loggedIn);
  liveState.douyinCookie.count = status?.count ?? 0;
}

let roomStore: ReturnType<typeof useBroadcastRoomMessage>;
let miteStore: ReturnType<typeof useMITEInteractionStore>;
let userInfoStore: ReturnType<typeof useUserInfoStore>;
let playersStore: ReturnType<typeof useLivePlayers>;
let settingsStore: ReturnType<typeof useSettingsHikeStore>;
let musicStore: ReturnType<typeof useMusicStore>;
let installed = false;

let dispatcher: DouyinDispatcher | null = null;
let activeClient: DyClient | null = null;
let imFetchController: ImFetchController | null = null;
let reconnectTimer: any = null;
let countdownTimer: any = null;
let audienceTimer: any = null;
let hotMessageTimer: any = null;
let currentRoom: CachedRoom | null = null;
let currentRoomId = '';
let lastDataAt = 0;
let wsFailures = 0;
let loginCancelled = false;
const giftMap = new Map<string, Map<string, number>>();

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------- 消息归一化

function clearGiftCombo(data: Mess): void {
  const beforeUser = giftMap.get(data.nickname);
  if (!beforeUser) return;
  beforeUser.delete(data.gift.name);
  if (beforeUser.size === 0) giftMap.delete(data.nickname);
}

function calcGiftIncrement(data: Mess): number {
  const beforeUser = giftMap.get(data.nickname);
  if (!beforeUser) {
    const map = new Map<string, number>();
    map.set(data.gift.name, data.gift.count);
    giftMap.set(data.nickname, map);
    return data.gift.count;
  }
  const beforeCount = beforeUser.get(data.gift.name);
  const count =
    beforeCount && data.gift.count > beforeCount ? data.gift.count - beforeCount : data.gift.count;
  beforeUser.set(data.gift.name, data.gift.count);
  return count;
}

/** 取流消息的唯一出口：清洗 + 算好连击增量，然后交给总线，不 import 任何业务配置 */
function onLiveMessage(data: Mess): void {
  const type = data.type ?? '';
  data.nickname = (data.nickname || '').replace(/[\(\)（）]/g, '');
  const giftName = data.gift?.name ?? '';
  const repeatEnd = Number(data.gift?.repeatEnd ?? 0);
  let giftCount = 0;
  if (type === 'gift') {
    if (repeatEnd) clearGiftCombo(data);
    else giftCount = calcGiftIncrement(data);
  }
  const ctx: LiveContext = {
    type,
    nickname: data.nickname,
    content: data.content ?? '',
    giftName,
    giftCount,
    repeatEnd,
    sendParams: {
      login_token: userInfoStore.login_token,
      account: userInfoStore.account,
      request_token: userInfoStore.request_token,
    },
    base: {
      playerName: miteStore.playerNameConfirm ?? '@a',
      type: data.type,
      nickname: data.nickname.replace(/[()（）]/g, ''),
      content: (data.content ?? '').replace(/[()（）]/g, ''),
      action: 'comment',
      plaftform: '抖音',
      count: giftCount,
    },
  };
  emit(data, ctx);
}

/** 触发器页「测试」按钮走同一条总线 */
export function sendTestMessage(msg: Mess): void {
  onLiveMessage(msg);
}

// ---------------------------------------------------------------- 连接流程

async function ensureDouyinLogin(): Promise<boolean> {
  let status = await checkCookieStatus();
  if (status?.loggedIn) {
    plog('第 1 步：已登录抖音，无需重新登录');
    return true;
  }
  liveState.stage = 'login';
  loginCancelled = false;
  plog('第 1 步：未登录，打开抖音登录窗口并等待登录完成（此阶段取流闸门关闭）');
  window.electronAPI.openDouyinLogin();
  for (let i = 0; i < 180; i++) {
    await sleep(1000);
    if (loginCancelled) return false;
    status = await checkCookieStatus(true);
    if (status?.loggedIn) {
      plog(`第 1 步完成：登录态就绪 Cookie=${status.count} 条，等待会话稳定`);
      await sleep(1000);
      return true;
    }
  }
  plog('第 1 步：等待登录超时（3 分钟），未启动取流');
  return false;
}

async function prepareRoomData(roomNum: string): Promise<CachedRoom | null> {
  liveState.stage = 'init';
  plog('第 2 步：登录态下重新抓取直播页，初始化 roomId / uniqueId 等房间数据');
  const room = await resolveRoomInfo(roomNum, true);
  if (!room) {
    plog('第 2 步失败：房间数据初始化失败');
    return null;
  }
  applyRoom(room);
  const status = await checkCookieStatus(true);
  if (status && !status.loggedIn) {
    plog('第 2 步失败：登录态在初始化过程中丢失');
    return null;
  }
  plog(`第 2 步完成：roomId=${room.roomId} uniqueId=${room.uniqueId} roomTitle=${room.roomTitle}`);
  return room;
}

function startStreaming(room: CachedRoom): void {
  liveState.stage = 'streaming';
  wsFailures = 0;
  dispatcher?.setEnabled(true);
  plog('第 3 步：数据初始化完成，打开取流闸门，开始获取消息');
  connection(room.roomId, room.uniqueId, room);
}

export function stopStreaming(): void {
  dispatcher?.setEnabled(false);
  lastDataAt = 0;
  wsFailures = 0;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  activeClient?.close();
  activeClient = null;
  imFetchController?.stop();
  imFetchController = null;
  currentRoom = null;
  currentRoomId = '';
}

export async function gotoConnect(): Promise<void> {
  if (!roomStore.roomNum) {
    roomStore.rnFlag = true;
    return;
  }
  if (!/\d{8,12}/.test(roomStore.roomNum)) {
    roomStore.rnFlag = true;
    return;
  }
  roomStore.rnFlag = false;
  roomStore.connectCode = -100;
  liveState.stage = 'idle';

  stopStreaming();
  if (!(await ensureDouyinLogin())) {
    liveState.stage = 'failed';
    roomStore.connectCode = 400;
    return;
  }
  const room = await prepareRoomData(roomStore.roomNum);
  if (!room) {
    liveState.stage = 'failed';
    roomStore.connectCode = 400;
    return;
  }
  startStreaming(room);
}

export function openDouyinLogin(): void {
  window.electronAPI.openDouyinLogin();
  plog('已打开抖音登录窗口');
}

export function cancelLoginWait(): void {
  loginCancelled = true;
  liveState.stage = 'failed';
  roomStore.connectCode = 400;
  plog('用户取消登录等待，未启动取流');
}

export async function clearDouyinUserInfo(): Promise<{
  ok: boolean;
  removed: number;
  remaining: number;
  reason?: string;
}> {
  stopStreaming();
  window.electronAPI.closeDouyinWindow();
  try {
    localStorage.removeItem('miteGiftRoom');
  } catch (e) {
    // ignore
  }
  const result = await window.electronAPI.clearDouyinSession();
  liveState.stage = 'idle';
  roomStore.connectCode = 100;
  const status = await checkCookieStatus();
  plog(
    `清除抖音用户信息 removed=${result.removed} remaining=${result.remaining}` +
      ` ok=${result.ok} loggedIn=${status?.loggedIn}`
  );
  return result;
}

function buildRoom(roomId: string, uniqueId: string, roomTitle?: string, avatar?: string): CachedRoom {
  return {
    roomNum: roomStore.roomNum,
    roomId,
    uniqueId,
    roomTitle: roomTitle ?? roomStore.roomTitle,
    avatar: avatar ?? roomStore.roomAvatar,
    savedAt: Date.now(),
  };
}

function applyRoom(room: CachedRoom): void {
  currentRoom = room;
  if (room.roomTitle) roomStore.roomTitle = room.roomTitle;
  if (room.avatar) roomStore.roomAvatar = room.avatar;
  writeCachedRoom(room);
}

const hadnleGottedDouyinHtml = (param: string): void => {
  plog('收到窗口房间信息回调：仅回填数据，不由此启动取流');
  const res = JSON.parse(param);
  if (res.avatar) roomStore.roomAvatar = res.avatar;
  if (res.roomTitle) roomStore.roomTitle = res.roomTitle;
  if (res.roomId && res.uniqueId) {
    writeCachedRoom(buildRoom(String(res.roomId), String(res.uniqueId), res.roomTitle, res.avatar));
  }
};

function connection(roomId: string, uniqueId: string, room?: CachedRoom | null): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  activeClient?.close();
  imFetchController?.stop();
  imFetchController = null;
  dispatcher?.reset();
  let sign = '';
  try {
    sign = window.getSign(roomId, uniqueId)['X-Bogus'];
  } catch (e) {
    plog(`签名生成失败 ${e}`);
  }
  currentRoomId = roomId;
  const now = Date.now();
  const wsUrl = `wss://webcast3-ws-web-hl.douyin.com/webcast/im/push/v2/?app_name=douyin_web&version_code=180800&webcast_sdk_version=1.3.0&update_version_code=1.3.0&compress=gzip&internal_ext=internal_src:dim|wss_push_room_id:${roomId}|wss_push_did:${uniqueId}|fetch_time:${now}|seq:1|wss_info:0-${now}-0-0&cursor=t-${now}_r-1_d-1_u-1_h-1&host=https://live.douyin.com&aid=6383&live_id=1&did_rule=3&debug=false&maxCacheMessageNumber=20&endpoint=live_pc&support_wrds=1&im_path=/webcast/im/fetch/&user_unique_id=${uniqueId}&device_platform=web&cookie_enabled=true&screen_width=1920&screen_height=1080&browser_language=zh-CN&browser_platform=Win32&browser_name=Mozilla&browser_version=5.0%20(Windows%20NT%2010.0;%20Win64;%20x64)%20AppleWebKit/537.36%20(KHTML,%20like%20Gecko)%20Chrome/111.0.0.0%20Safari/537.36%20Edg/111.0.1661.62&browser_online=true&tz_name=Asia/Shanghai&identity=audience&room_id=${roomId}&heartbeatDuration=0&signature=${sign}`;

  const client = new DyClient();
  activeClient = client;
  try {
    client.init(wsUrl);
  } catch (e) {
    plog(`自建 WS 初始化失败 ${e}`);
  }
  client.accept = (message: proto.Message) => {
    if (message) dispatcher?.feedMessages([message], '工具WS');
  };
  client.onOff = (flag: boolean, detail?: string) => {
    if (flag) {
      wsFailures = 0;
      roomStore.connectCode = 200;
      plog('工具自身 WS 已连接');
      return;
    }
    wsFailures++;
    if (Date.now() - lastDataAt > 5000) roomStore.connectCode = 400;
    plog(`工具自身 WS 断开${detail ? ` | ${detail}` : ''}`);
    if (wsFailures >= 3) {
      plog('工具 WS 连续 3 次握手失败，停止重连；改由 im/fetch / 页面 WS 取流');
      return;
    }
    plog('工具自身 WS 5 秒后重连');
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (currentRoom) connection(currentRoom.roomId, currentRoom.uniqueId, currentRoom);
    }, 5000);
  };

  imFetchController = startImFetch({
    roomId,
    uniqueId,
    signature: sign,
    dispatcher: dispatcher!,
    onActivity: () => {
      lastDataAt = Date.now();
      if (roomStore.connectCode !== 200) {
        roomStore.connectCode = 200;
        plog('im/fetch 已收到消息，数据通道判定为连通');
      }
    },
  });
  if (room) applyRoom(room);
  plog(`启动自建抖音连接 roomId=${roomId} uniqueId=${uniqueId}`);
}

// ---------------------------------------------------------------- 其它常驻能力

export function connectToGame(): void {
  miteStore.pushWSStatus = CONNECT_STATUS.LOADING;
  if (!miteStore.pushWSSocket || miteStore.pushWSSocket.readyState === WebSocket.CLOSED) {
    miteStore.pushWSSocket = new WebSocket(miteStore.pushWS);
    miteStore.pushWSSocket.onclose = () => {
      miteStore.pushWSStatus = CONNECT_STATUS.CLOSE;
      miteStore.pushWSSocket = undefined;
    };
    miteStore.pushWSSocket.onerror = () => {
      miteStore.pushWSStatus = CONNECT_STATUS.ERROR;
      miteStore.pushWSSocket = undefined;
    };
    miteStore.pushWSSocket.onopen = () => {
      miteStore.pushWSStatus = CONNECT_STATUS.OPEN;
    };
  }
}

export function startOvertime(): void {
  if (countdownTimer) return;
  countdownTimer = setInterval(() => {
    if (miteStore.resetTime > 0) miteStore.resetTime -= 1;
  }, 1000);
  liveState.isCounting = true;
}

export function pauseOvertime(): void {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
  liveState.isCounting = false;
}

export function resetOvertime(): void {
  miteStore.resetTime = 0;
  pauseOvertime();
}

/** 打开子窗口时自动应用上次拖拽保存的宽高 */
export function openChildWindowWithSavedSize(pathName: string): void {
  const size = settingsStore.getChildWindowSize(pathName);
  window.electronAPI.openChildWindow(pathName, size?.[0], size?.[1]);
}

export function toggleChatListWindow(): void {
  roomStore.isOpenChatListWindow = !roomStore.isOpenChatListWindow;
  if (roomStore.isOpenChatListWindow) {
    openChildWindowWithSavedSize('/Child/ChatList');
  } else {
    window.electronAPI.windowAction('close', '/Child/ChatList');
  }
}

function getGiftList(): void {
  getGiftListApi(627454899625).then((res: any) => {
    if (res.status_code == 0) {
      const list: any[] = [];
      res.data.pages.forEach((page: any) => {
        page.gifts.forEach((giftItem: any) => {
          list.push({
            name: giftItem.name,
            diamond_count: giftItem.diamond_count,
            imgUrl: giftItem.icon.url_list[0],
          });
        });
      });
      list.sort((a, b) => a.diamond_count - b.diamond_count);
      miteStore.giftOptions = list;
    }
  });
}

function startPollings(): void {
  if (audienceTimer) return;
  audienceTimer = setInterval(() => {
    if (!currentRoomId) return;
    getAudianceListApi(currentRoomId).then((res: any) => {
      playersStore.playerList = res.data.ranks;
    });
  }, 10000);
  hotMessageTimer = setInterval(() => {
    if (playersStore.hotMessageList.length) {
      Object.assign(playersStore.currentActivePlayer, playersStore.hotMessageList.shift());
    }
  }, 2000);
}

/** 由 main.ts 在 app.use(pinia) 之后调用一次；幂等 */
export function installLiveRuntime(pinia: Pinia): void {
  if (installed) return;
  installed = true;
  roomStore = useBroadcastRoomMessage(pinia);
  miteStore = useMITEInteractionStore(pinia);
  userInfoStore = useUserInfoStore(pinia);
  playersStore = useLivePlayers(pinia);
  settingsStore = useSettingsHikeStore(pinia);
  musicStore = useMusicStore(pinia);

  // 子窗口被自己关闭时，把主窗口的「开启/关闭独立窗口」按钮状态同步回来
  window.electronAPI?.onChildWindowClosed?.((pathName) => {
    if (pathName.includes('ChatList')) {
      roomStore.isOpenChatListWindow = false;
      plog('弹幕独立窗口已关闭，按钮状态已同步');
    }
    if (pathName.includes('GameTriggerWindow')) {
      miteStore.isOpenTriggerWindow = false;
      plog('礼物关联独立窗口已关闭，按钮状态已同步');
    }
    if (pathName.includes('OvertimeWindow')) {
      miteStore.isOpenOvertimeWindow = false;
      pauseOvertime();
      plog('加班独立窗口已关闭，按钮状态已同步，计时已停止');
    }
    if (pathName.includes('SongRequestWindow')) {
      musicStore.isOpenSongRequestWindow = false;
      plog('点歌独立窗口已关闭，按钮状态已同步');
    }
  });

  installFeatures(pinia);
  dispatcher = createDouyinDispatcher(onLiveMessage);
  window.hadnleGottedDouyinHtml = hadnleGottedDouyinHtml;

  window.electronAPI?.onTappedFrame?.((base64: string) => {
    try {
      dispatcher?.feedFrame(base64ToBytes(base64), '页面WS');
    } catch (e) {
      plog(`页面WS 帧解析失败 ${e}`);
    }
  });
  window.electronAPI?.onDouyinWsUrl?.((url: string) => {
    const params = parseWsParams(url);
    if (!params) return;
    plog(`页面WS 参数 roomId=${params.roomId} uniqueId=${params.uniqueId}`);
    writeCachedRoom(buildRoom(params.roomId, params.uniqueId));
  });

  startPollings();
  getGiftList();
  void refreshDouyinCookieStatus();
  plog('不自动连接直播间：只有用户点击「连接」后才会建立取流连接');
}
