<template>
    <div class="l-box">
        <div class="dy-form">
            <div>
                <!-- <el-button @click="testOpen">打开 </el-button> -->
               <!-- <el-button @click="test">测试</el-button>  -->
                <div class="dy-title">直播间信息</div>
                <div class="dy-room-box row " :class="{
                    error: broadcastRoomMessage.rnFlag,
                }">
                    <div class="dy-room-tag">房间号</div>
                    <input v-model="broadcastRoomMessage.roomNum" type="text" class="dy-room-input" placeholder="请输入12位房间号"/>
                    <el-button type="primary" @click="gotoConnect" :loading="broadcastRoomMessage.connectCode == -100"
                        :disabled="broadcastRoomMessage.connectCode == 200">连接</el-button>
                </div>
                <div class="dy-login-tip" >
                    <span>{{ stageText }}</span>
                    <el-button size="small" v-if="connectionStage === 'login'" @click="openDouyinLogin">打开登录窗口</el-button>
                    <el-button size="small" v-if="connectionStage === 'login'" @click="cancelLoginWait">取消</el-button>
                    <el-button size="small" type="warning" plain @click="clearDouyinUserInfo">清除抖音用户信息（以防万一）</el-button>
                </div>
            </div>
            <div>
                <div class="dy-title row jc-sb">
                    <span>加班控制区</span>
                    <span>{{ formatResetTime(miteInteractionStore.resetTime) }}</span>
                </div>
                <div>
                    <div class="row ai-c" style="margin: 10px 0;">
                        <span class="fs-0">修改时间：</span>
                        <el-input v-model="miteInteractionStore.resetTime" :disabled="isBeginTimeCountdown"></el-input>
                        <span class="fs-0"> 秒</span>
                    </div>
                    <div class="time-message-box">
                        <div v-for="message in miteInteractionStore.workTimeMessageList">
                            {{ message }}
                        </div>
                    </div>
                    <el-button-group>
                        <el-button type="primary" @click="beginTimeCountdown" :disabled="isBeginTimeCountdown">开始加班</el-button>
                        <el-button type="warning" @click="pauseTimeCountdown" :disabled="!isBeginTimeCountdown">暂停加班</el-button>
                        <el-popconfirm
                            title="是否确认清除剩余时间？"
                            placement="top-start"
                            confirm-button-text="确定"
                            cancel-button-text="取消"
                            @confirm="resetTimeCountdown"
                        >
                            <template #reference>
                                <el-button type="danger">重置加班</el-button>
                            </template>
                        </el-popconfirm>
                    </el-button-group>
                </div>
            </div>

            <div class="dy-title row jc-sb">
                <div class="row ai-c">
                    <span style="margin-right:5px">弹幕信息</span>
                </div>
                <span 
                    v-if="broadcastRoomMessage.connectCode !== 100" 
                    class="state" 
                    :class="{
                        success: broadcastRoomMessage.connectCode === 200,
                        fail: broadcastRoomMessage.connectCode === 400,
                    }"
                >{{ broadcastRoomMessage.connectCode === 200 ? "连接成功" : "连接失败" }}</span>
               
            </div>
            <div class="row ai-c">
                <el-divider border-style="dotted"/>
                <el-button @click="openChatListWindow" type="primary" size="small">{{broadcastRoomMessage.isOpenChatListWindow  ? '关闭': '开启'}}独立窗口</el-button>
            </div>
            <div class="dy-room-info" v-if="broadcastRoomMessage.connectCode !== 100">
                <div class="title-box">
                    <img :src="broadcastRoomMessage.roomAvatar" alt="头像" />
                    <span>{{ broadcastRoomMessage.roomTitle }}</span>
                </div>
                <div class="info-item">
                    <span class="tit">主播粉丝数：</span>
                    <span class="text">{{ broadcastRoomMessage.followCount }}</span>
                </div>
                <div class="info-item">
                    <span class="tit">累计观看人数：</span>
                    <span class="text">{{ broadcastRoomMessage.totalUserCount }}</span>
                </div>
                <div class="info-item">
                    <span class="tit">在线观众数：</span>
                    <span class="text">{{ broadcastRoomMessage.memberCount }}</span>
                </div>
                <div class="info-item">
                    <span class="tit">点赞数：</span>
                    <span class="text">{{ broadcastRoomMessage.likeCount }}</span>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { DyClient } from '../../utils/client';
import { getAudianceListApi } from '../../api/commonApi';
import {
  base64ToBytes,
  checkCookieStatus,
  createDouyinDispatcher,
  parseWsParams,
  plog,
  resolveRoomInfo,
  startImFetch,
  STREAM_VERSION,
  writeCachedRoom,
} from '../../utils/douyinStream';
import type { CachedRoom, ImFetchController } from '../../utils/douyinStream';
import { computed, inject, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { encrypt } from '../../utils/crypto';
import { useMITEInteractionStore } from '../../store/miteInteraction'
import {  useBroadcastRoomMessage } from '../../store/broadcastRoomMessage'
import { useUserInfoStore } from '../../store/userInfo'
import { useRoute } from 'vue-router';
import { gameTypeOptions, formatResetTime, formatDate } from '../../utils';
import { useLivePlayers } from '../../store/livePlayers'
import { TimeUnit, TriggerType } from '../../typings/types';

const route = useRoute()
const userInfoStore = useUserInfoStore()

const miteInteractionStore = useMITEInteractionStore()

const broadcastRoomMessage = useBroadcastRoomMessage()

const livePlayers = useLivePlayers()

// 仅开发环境：清除抖音用户信息，重新验证「登录 → 数据初始化 → 取流」流程
const isDev = import.meta.env.DEV
const clearDouyinUserInfo = async () => {
    if (!isDev) return
    stopStreaming()
    window.electronAPI.closeDouyinWindow()
    try {
        localStorage.removeItem('miteGiftRoom')
    } catch (e) {
        // localStorage 不可用时忽略
    }
    const result = await window.electronAPI.clearDouyinSession()
    connectionStage.value = 'idle'
    broadcastRoomMessage.connectCode = 100
    const status = await checkCookieStatus()
    plog(
        `清除抖音用户信息 removed=${result.removed} remaining=${result.remaining}` +
        ` ok=${result.ok} loggedIn=${status?.loggedIn}`
    )
    if (result.ok && result.remaining === 0) {
        ElMessage.success(`已清除 ${result.removed} 条抖音 Cookie，请重新点「连接」验证登录流程`)
    } else {
        ElMessage.warning(`已清除 ${result.removed} 条，仍有 ${result.remaining} 条残留 ${result.reason ?? ''}`)
    }
}

type ConnectStage ='idle' | 'login' | 'init' | 'streaming' | 'failed'
const connectionStage = ref<ConnectStage>('idle')
const stageText = computed(() => {
    switch (connectionStage.value) {
        case 'login': return '第 1 步：请在抖音窗口完成登录，登录完成前不会获取任何消息'
        case 'init': return '第 2 步：登录完成，正在初始化房间数据…'
        case 'failed': return '连接未完成，请检查登录状态后重新点「连接」'
        default: return ''
    }
})

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
const openDouyinLogin = () => {
    window.electronAPI.openDouyinLogin();
    plog('已打开抖音登录窗口');
}
let loginCancelled = false
const cancelLoginWait = () => {
    loginCancelled = true;
    connectionStage.value = 'failed';
    broadcastRoomMessage.connectCode = 400;
    plog('用户取消登录等待，未启动取流');
}

// 三路取流共享同一个分发器：跨来源哈希去重 + 20 秒历史消息过滤后，
// 业务层（handleChat）只会收到一条消息，避免列表与游戏内重复。
const dispatcher = createDouyinDispatcher((chat: Mess) => handleChat(chat));
let activeClient: DyClient | null = null;
let imFetchController: ImFetchController | null = null;
let reconnectTimer: any = null;
let currentRoom: CachedRoom | null = null;
let lastDataAt = 0;
let wsFailures = 0;

const openChatListWindow = () => {
    broadcastRoomMessage.isOpenChatListWindow = !broadcastRoomMessage.isOpenChatListWindow
    if(broadcastRoomMessage.isOpenChatListWindow){
        window.electronAPI.openChildWindow("/Child/ChatList");
    } else {
        window.electronAPI.windowAction("close", "/Child/ChatList");
    }
}

const channel = new BroadcastChannel('windowSync');
broadcastRoomMessage.$subscribe((mutation, state) => {
    channel.postMessage({
        type: 'update-room-message',
        data: { state: JSON.stringify(state) }
    });
})

miteInteractionStore.$subscribe((mutation, state) => {
    channel.postMessage({
        type: 'update-trigger-message',
        data: { state: JSON.stringify(state)}
    });
})
let timer: any;
const isBeginTimeCountdown = ref(false)

const beginTimeCountdown = () => {
    timer = setInterval(() => {
        if(miteInteractionStore.resetTime  > 0){
            miteInteractionStore.resetTime -= 1;
        }
    }, 1000)
    isBeginTimeCountdown.value = true
}
const pauseTimeCountdown = () => {
    if(timer){
        clearInterval(timer)
        timer = undefined
    }
    isBeginTimeCountdown.value = false
}
const resetTimeCountdown = () => {
    miteInteractionStore.resetTime = 0;
    pauseTimeCountdown();
}

livePlayers.$subscribe((mutation, state) => {
    channel.postMessage({
        type: 'update-live-players',
        data: { state: JSON.stringify(state) }
    });
})



/**
 * 第 1 步：登录门禁。未登录时打开抖音窗口并阻塞等待，
 * 登录完成且会话 Cookie 稳定之前，取流闸门始终关闭，不会收到任何消息。
 */
async function ensureDouyinLogin(): Promise<boolean> {
    let status = await checkCookieStatus()
    if (status?.loggedIn) {
        plog('第 1 步：已登录抖音，无需重新登录')
        return true
    }
    connectionStage.value = 'login'
    loginCancelled = false
    plog('第 1 步：未登录，打开抖音登录窗口并等待登录完成（此阶段取流闸门关闭）')
    window.electronAPI.openDouyinLogin()
    for (let i = 0; i < 180; i++) {
        await sleep(1000)
        if (loginCancelled) return false
        status = await checkCookieStatus(true)
        if (status?.loggedIn) {
            plog(`第 1 步完成：登录态就绪 Cookie=${status.count} 条，等待会话稳定`)
            await sleep(1000)
            return true
        }
    }
    plog('第 1 步：等待登录超时（3 分钟），未启动取流')
    return false
}

/**
 * 第 2 步：登录之后的数据初始化。
 * 用完整登录态重新抓直播页，拿到 roomId / uniqueId，写入缓存并更新界面。
 */
async function prepareRoomData(roomNum: string): Promise<CachedRoom | null> {
    connectionStage.value = 'init'
    plog('第 2 步：登录态下重新抓取直播页，初始化 roomId / uniqueId 等房间数据')
    const room = await resolveRoomInfo(roomNum, true)
    if (!room) {
        plog('第 2 步失败：房间数据初始化失败')
        return null
    }
    applyRoom(room)
    const status = await checkCookieStatus(true)
    if (status && !status.loggedIn) {
        plog('第 2 步失败：登录态在初始化过程中丢失')
        return null
    }
    plog(`第 2 步完成：roomId=${room.roomId} uniqueId=${room.uniqueId} roomTitle=${room.roomTitle}`)
    return room
}

/** 第 3 步：登录与数据初始化都完成后，才打开取流闸门 */
function startStreaming(room: CachedRoom) {
    connectionStage.value = 'streaming'
    wsFailures = 0
    dispatcher.setEnabled(true)
    plog('第 3 步：数据初始化完成，打开取流闸门，开始获取消息')
    // 登录窗口保留，页面 WS 的 CDP 抓帧可作为第三路取流来源
    connection(room.roomId, room.uniqueId, room)
}

/** 重新连接或失败时彻底停掉旧取流，避免用旧会话继续收消息 */
function stopStreaming() {
    dispatcher.setEnabled(false)
    lastDataAt = 0
    wsFailures = 0
    if (reconnectTimer) {
        clearTimeout(reconnectTimer)
        reconnectTimer = null
    }
    activeClient?.close()
    activeClient = null
    imFetchController?.stop()
    imFetchController = null
    currentRoom = null
}

/**
 * 连接直播间：登录 → 数据初始化 → 消息获取，严格按序串行执行
 */
async function gotoConnect() {
    if (!broadcastRoomMessage.roomNum) {
        broadcastRoomMessage.rnFlag = true;
        return;
    }
    if (!/\d{8,12}/.test(broadcastRoomMessage.roomNum)) {
        broadcastRoomMessage.rnFlag = true;
        return;
    }
    broadcastRoomMessage.rnFlag = false;
    broadcastRoomMessage.connectCode = -100;
    connectionStage.value = 'idle';

    stopStreaming()

    if (!(await ensureDouyinLogin())) {
        connectionStage.value = 'failed'
        broadcastRoomMessage.connectCode = 400
        return
    }

    const room = await prepareRoomData(broadcastRoomMessage.roomNum)
    if (!room) {
        connectionStage.value = 'failed'
        broadcastRoomMessage.connectCode = 400
        return
    }

    startStreaming(room)
}

const hadnleGottedDouyinHtml = (param: string) => {
    // 抖音窗口的旁路回调只回填展示数据，绝不直接启动取流；
    // 连接统一由「登录 → 数据初始化 → 消息获取」流程发起。
    plog('收到窗口房间信息回调：仅回填数据，不由此启动取流');
    let res = JSON.parse(param)
    if (res.avatar) broadcastRoomMessage.roomAvatar = res.avatar;
    if (res.roomTitle) broadcastRoomMessage.roomTitle = res.roomTitle;
    if (res.roomId && res.uniqueId) {
        writeCachedRoom(buildRoom(String(res.roomId), String(res.uniqueId), res.roomTitle, res.avatar));
    }
}
window.hadnleGottedDouyinHtml = hadnleGottedDouyinHtml
const roomIdLocal = ref<string>('')

function buildRoom(roomId: string, uniqueId: string, roomTitle?: string, avatar?: string): CachedRoom {
    return {
        roomNum: broadcastRoomMessage.roomNum,
        roomId,
        uniqueId,
        roomTitle: roomTitle ?? broadcastRoomMessage.roomTitle,
        avatar: avatar ?? broadcastRoomMessage.roomAvatar,
        savedAt: Date.now(),
    };
}

function applyRoom(room: CachedRoom) {
    currentRoom = room;
    if (room.roomTitle) broadcastRoomMessage.roomTitle = room.roomTitle;
    if (room.avatar) broadcastRoomMessage.roomAvatar = room.avatar;
    writeCachedRoom(room);
}
/**
 * 链接弹幕
 * @param roomId
 * @param uniqueId
 */
function connection(roomId: string, uniqueId: string, room?: CachedRoom | null) {
    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }
    activeClient?.close();
    imFetchController?.stop();
    imFetchController = null;
    dispatcher.reset();
    let sign = '';
    try {
        sign = window.getSign(roomId, uniqueId)['X-Bogus'];
    } catch (e) {
        plog(`签名生成失败 ${e}`);
    }
    roomIdLocal.value = roomId;
    let now = Date.now();
    let wsUrl = `wss://webcast3-ws-web-hl.douyin.com/webcast/im/push/v2/?app_name=douyin_web&version_code=180800&webcast_sdk_version=1.3.0&update_version_code=1.3.0&compress=gzip&internal_ext=internal_src:dim|wss_push_room_id:${roomId}|wss_push_did:${uniqueId}|fetch_time:${now}|seq:1|wss_info:0-${now}-0-0&cursor=t-${now}_r-1_d-1_u-1_h-1&host=https://live.douyin.com&aid=6383&live_id=1&did_rule=3&debug=false&maxCacheMessageNumber=20&endpoint=live_pc&support_wrds=1&im_path=/webcast/im/fetch/&user_unique_id=${uniqueId}&device_platform=web&cookie_enabled=true&screen_width=1920&screen_height=1080&browser_language=zh-CN&browser_platform=Win32&browser_name=Mozilla&browser_version=5.0%20(Windows%20NT%2010.0;%20Win64;%20x64)%20AppleWebKit/537.36%20(KHTML,%20like%20Gecko)%20Chrome/111.0.0.0%20Safari/537.36%20Edg/111.0.1661.62&browser_online=true&tz_name=Asia/Shanghai&identity=audience&room_id=${roomId}&heartbeatDuration=0&signature=${sign}`;
    // 服务地址 发送
    const client = new DyClient();
    activeClient = client;
    try {
        client.init(wsUrl);
    } catch (e) {
        // 自建 WS 失败时仍保留 im/fetch 与页面 WS 两路取流
        plog(`自建 WS 初始化失败 ${e}`);
    }
    client.accept = (message: proto.Message) => {
        if (message) dispatcher.feedMessages([message], '工具WS');
    };
    client.onOff = (flag: boolean, detail?: string) => {
        if (flag) {
            wsFailures = 0;
            broadcastRoomMessage.connectCode = 200;
            plog('工具自身 WS 已连接');
            return;
        }
        wsFailures++;
        // im/fetch 仍在正常收消息时，不要因为 WS 重连就误报"连接失败"
        if (Date.now() - lastDataAt > 5000) {
            broadcastRoomMessage.connectCode = 400;
        }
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

    // 第二路：im/fetch 轮询；第三路：抖音页面 WS 的 CDP 抓帧（监听在下方注册）
    imFetchController = startImFetch({
        roomId, uniqueId, signature: sign, dispatcher,
        onActivity: () => {
            lastDataAt = Date.now();
            if (broadcastRoomMessage.connectCode !== 200) {
                broadcastRoomMessage.connectCode = 200;
                plog('im/fetch 已收到消息，数据通道判定为连通');
            }
        }
    });
    if (room) applyRoom(room);
    plog(`启动自建抖音连接 roomId=${roomId} uniqueId=${uniqueId}`);
}

function getAudianceList() {
    setInterval(() => {
        if(roomIdLocal.value){
            getAudianceListApi(roomIdLocal.value).then((res: any) => {
                // console.log(res);
                livePlayers.playerList = res.data.ranks
            });
        }
    }, 10000)
}
getAudianceList()

function getCurrentHotMessage() {
    setInterval(() => {
        if(livePlayers.hotMessageList.length) {
            Object.assign(livePlayers.currentActivePlayer, livePlayers.hotMessageList.shift())
        }
    }, 2000)
}
getCurrentHotMessage()

// 第三路取流：主进程 CDP 抓到的抖音直播页 WS 二进制帧
window.electronAPI?.onTappedFrame?.((base64: string) => {
    try {
        dispatcher.feedFrame(base64ToBytes(base64), '页面WS');
    } catch (e) {
        plog(`页面WS 帧解析失败 ${e}`);
    }
});
// 页面 WS 地址里带 roomId / uniqueId，只记录为兜底数据，不主动建立连接
window.electronAPI?.onDouyinWsUrl?.((url: string) => {
    const params = parseWsParams(url);
    if (!params) return;
    plog(`页面WS 参数 roomId=${params.roomId} uniqueId=${params.uniqueId}`);
    writeCachedRoom(buildRoom(params.roomId, params.uniqueId));
});

plog(`补丁已加载 ${STREAM_VERSION} href=${location.href}`);
// 启动时只探测、不展示；登录态判断统一在点「连接」后的第 1 步进行
checkCookieStatus(true);

// 不自动连接直播间：只有用户点击"连接"后才会建立取流连接。

/**
 * 生成指定范围内的随机整数
 * @param min 最小值（包含）
 * @param max 最大值（包含）
 * @returns 范围内的随机整数
 */
function getRandomInt(min: number, max: number): number {
    min = Math.ceil(min);
    max = Math.floor(max);
    return Math.floor(Math.random() * (max - min + 1)) + min;
}
function getGiftAction(type: string, keywords: string) {
    // console.log(keywords)
    let target = miteInteractionStore.getCurrentGameActions()?.actions.find(e => e.sourceType == type && e.keywords == keywords)
    if (target) {
        if(target.type == TriggerType.GAME){
            if(target.action == 'random') {
                let targetGame = gameTypeOptions.find(gameType => miteInteractionStore.currentGameType  == gameType.value)
                if(targetGame){
                    let currentChoise = targetGame.actions.filter(e => e.value != "random")
                    return currentChoise[Math.floor(Math.random() * currentChoise.length)].value
                } else {
                    return 'comment'
                }
            } else {
                return target.action
            }
        } else {
            return 'comment'
        }
    } else {
        return 'comment'
    }
}
function getGiftPlayerName(type: string, keywords: string) {
    // console.log(keywords)
    let target = miteInteractionStore.getCurrentGameActions()?.actions.find(e => e.sourceType == type && e.keywords == keywords)
    if (target) {
        return target.playerName
    } else {
        return miteInteractionStore.playerNameConfirm ?? "@a"
    }
}
const testOpen = () =>  {
    window.open('https://wensc.cn')
}
const test = () => {
    let message = {
        id: 1,
        type: 'gift',
        content: '小心送给主播粉丝团灯牌1个',
        nickname: '测试',
        /**
         * 在线观众
         */
        memberCount: 1,
        /**
         * 点赞数
         */
        likeCount: 1,
        /**
         * 主播粉丝数
         */
        followCount: 1,
        /**
         * 累计观看人数
         */
        totalUserCount: 1,
        rank: [],
        gift: {
            count: 999,
            name: '小心心',
            url: '',
            desc: '',
            repeatEnd: 0
        }
    }
    handleChat(message)
    let message1 = {
        id: 1,
        type: 'gift',
        content: '测试',
        nickname: '测试',
        /**
         * 在线观众
         */
        memberCount: 1,
        /**
         * 点赞数
         */
        likeCount: 1,
        /**
         * 主播粉丝数
         */
        followCount: 1,
        /**
         * 累计观看人数
         */
        totalUserCount: 1,
        rank: [],
        gift: {
            count: 999,
            name: '小心心',
            url: '',
            desc: '',
            repeatEnd: 1
        }
    }
    handleChat(message1)
}
const giftMap = ref(new Map<string, Map<string, number>>());

/** 连击结束时清理计数，保证下一次同名礼物不会算成增量错误 */
function clearGiftCombo(data: Mess) {
    const beforeUser = giftMap.value.get(data.nickname);
    if (!beforeUser) return;
    beforeUser.delete(data.gift.name);
    if (beforeUser.size === 0) giftMap.value.delete(data.nickname);
}

/**
 * 处理信息
 * @param chat
 */
function handleChat(data: Mess) {
    let type = data.type;
    let sendParams = {
        login_token: userInfoStore.login_token,
        account: userInfoStore.account,
    }
    data.nickname = data.nickname.replace(/[\(\)（）]/g, '')
    let encryptMessage = {
        playerName: miteInteractionStore.playerNameConfirm ?? '@a',
        type: data.type,
        nickname: data.nickname.replace(/[()（）]/g, ''),
        content: data.content.replace(/[()（）]/g, ''),
        action: 'comment',
        plaftform: '抖音',
        count: 0
    }
    switch (type) {
        case 'chat':
            broadcastRoomMessage.chatList!.unshift(data);
            if (broadcastRoomMessage.chatList?.length == 20) {
                broadcastRoomMessage.chatList!.pop();
            }
            if (miteInteractionStore.isPushMessageToGame) {
                encryptMessage.action = getGiftAction('comment', data.content)
                //发送信息
                relayMess(JSON.stringify({
                    ...sendParams,
                    encryptMessage: encrypt(JSON.stringify(encryptMessage), userInfoStore.request_token)
                }));
            }
            break;
        case 'member':
            addHotMessage(data)
            broadcastRoomMessage.memberCount = data.memberCount;
            break;
        case 'like':
            addHotMessage(data)
            broadcastRoomMessage.likeCount = data.likeCount;
            break;
        case 'gift': {
            // 抖音连击礼物会推 repeatEnd=0（开始）和 repeatEnd=1（结束）两条。
            // 结束消息只用来清理连击计数，不能再插入列表或转发，否则界面出现两条记录。
            if (data.gift.repeatEnd) {
                clearGiftCombo(data);
                break;
            }
            broadcastRoomMessage.giftList!.unshift(data);
            const beforeUser = giftMap.value.get(data.nickname);
            if (beforeUser) {
                const beforeCount = beforeUser.get(data.gift.name);
                if (beforeCount) {
                    encryptMessage.count = data.gift.count > beforeCount
                        ? data.gift.count - beforeCount
                        : data.gift.count;
                } else {
                    encryptMessage.count = data.gift.count;
                }
                beforeUser.set(data.gift.name, data.gift.count);
            } else {
                encryptMessage.count = data.gift.count;
                const currentGiftMap = new Map<string, number>();
                currentGiftMap.set(data.gift.name, data.gift.count);
                giftMap.value.set(data.nickname, currentGiftMap);
            }
            if (encryptMessage.count > 0) {
                // 一次礼物只发一条 gift 指令。
                // 旧实现这里还会先发一条内容相同的 comment 指令，游戏内因此出现两行。
                encryptMessage.action = getGiftAction('gift', data.gift.name)
                encryptMessage.playerName = getGiftPlayerName('gift', data.gift.name)
                calcTime('gift', data.gift.name, encryptMessage)
                relayMess(JSON.stringify({
                    ...sendParams,
                    encryptMessage: encrypt(JSON.stringify(encryptMessage), userInfoStore.request_token)
                }));
            }
            break;
        }
        case 'social':
            addHotMessage(data)
            broadcastRoomMessage.followCount = data.followCount;
            break;
        case 'room':
            broadcastRoomMessage.memberCount = data.memberCount;
            broadcastRoomMessage.totalUserCount = data.totalUserCount;
            broadcastRoomMessage.rankList!.length = 0;
            broadcastRoomMessage.rankList!.push(...data.rank);
            break;
    }
}

let parent = inject<any>('parent')
parent.send = handleChat

function calcTime(type: string, keywords: string, encryptMessage: any){
    
    let target = miteInteractionStore.getCurrentGameActions()?.actions.find(e => e.sourceType == type && e.keywords == keywords)
    if(target && target.type == TriggerType.TIME){
        let timeTotal = 0
        if(target?.timeIsRandom) {
            if(target.timeForceRandom){
                timeTotal = getRandomInt(target.timeRandomMin, target.timeRandomMax) * encryptMessage.count
            } else {
                for (let index = 0; index < encryptMessage.count; index++) {
                    timeTotal += getRandomInt(target.timeRandomMin, target.timeRandomMax)
                }
            }
            miteInteractionStore.resetTime += timeTotal
        } else {
            timeTotal = (target.timeUnit == TimeUnit.SECONDS ? target.timeValue : target.timeUnit == TimeUnit.MINUTES ? target.timeValue * 60 : target.timeValue * 60 * 60) * encryptMessage.count
            miteInteractionStore.resetTime += timeTotal
        }
        miteInteractionStore.workTimeMessageList.unshift(`${formatDate(new Date(), 'hh:mm:ss')}[${encryptMessage.nickname}]：${timeTotal > 0 ? '增加了'+ formatResetTime(timeTotal) : '减少了' + formatResetTime(-timeTotal)}`)
        if(miteInteractionStore.resetTime < 0) {
            miteInteractionStore.resetTime = 0
        }
    }
}

function addHotMessage(data: Mess) {
    livePlayers.hotMessageList!.push(data);
}

/**
 * 转发消息
 * @param data
 */
function relayMess(msg: string) {
    // console.log(msg)
    miteInteractionStore.pushWSSocket?.send(msg);
}
</script>

<style lang="less" scoped>
.time-message-box{
    height: 100px;
    overflow-y: scroll;
    border: 1px solid #aaa;
    padding: 5px;
    margin: 5px 0;
    border-radius: 5px;
}
.dy-form {
    width: 100%;
    height: 100%;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;

    .dy-login-tip {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        margin: 0 8px 12px;
        font-size: 12px;
        line-height: 1.5;
        color: #d48806;
    }

    .dy-dev-tools {
        margin: 0 8px 12px;
    }

    .dy-title {
        position: relative;
        font-size: 18px;
        font-weight: bold;
        padding: 8px 5px;
        
        margin-bottom: 8px;

        .state {
            font-size: 16px;
            font-weight: normal;

            &.success {
                color: #98d98e;
            }

            &.fail {
                color: #f7315d;
            }
        }
    }

    .dy-room-box {
        max-width: 420px;
        height: 36px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        border: 1px solid #9aa7b1;
        border-radius: 5px;
        overflow: hidden;
        box-sizing: border-box;
        margin: 12px 8px;
        margin-bottom: 24px;
        flex-shrink: 0;

        &.error {
            border-color: #fa5232;
        }

        .dy-room-tag {
            flex-shrink: 0;
            text-align: center;
            padding: 0 12px;
            box-sizing: border-box;
        }

        .dy-room-input {
            min-width: 114px;
            height: 100%;
            font-size: 14px;
            color: #5c4f55;
            flex-grow: 1;
            height: 100%;
            outline: none;
            border: none;
            padding: 0;
        }

        .dy-room-btn {
            cursor: pointer;
            user-select: none;
            flex-shrink: 0;
            outline: none;
            height: 100%;
            border: none;
            padding: 0;
            box-sizing: border-box;
            padding: 0 24px;
            background-color: #a9b7c2;
        }
    }

    .dy-room-info {
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
        padding: 12px 8px;

        .title-box {
            display: flex;
            align-items: center;
            margin: 12px 0;

            img {
                border-radius: 50%;
                width: 64px;
                height: 64px;
                border: 1px solid #ccc;
            }

            span {
                margin-left: 12px;
                font-size: 16px;
                font-weight: bold;
                color: #8b968d;
            }
        }

        .info-item {
            font-size: 14px;
            font-weight: bold;

            &+.info-item {
                margin-top: 8px;
            }

            .tit {
                margin-right: 12px;
                color: #333631;
            }

            .text {
                color: #9e9478;
            }
        }
    }
}
</style>
