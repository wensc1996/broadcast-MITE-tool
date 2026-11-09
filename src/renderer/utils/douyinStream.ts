import {
  decodeFrame, decodeResponse, handleJsonMessage, handleMessage, readMessageMeta,
} from './client';
import type { DouyinCookieStatus } from '../typings/electron';

/**
 * 三路取流（工具 WS / 页面 WS CDP 抓帧 / im-fetch 轮询）统一入口。
 * 对应《直播互动工具修复记录_2026-11-08》giftfix-8 的 feedMessages + 去重 + 房间恢复。
 */
export const STREAM_VERSION = 'giftfix-src-1';

/** 丢弃 createTime 超过 20 秒的历史消息，避免重连后"考古"式回放 */
const MAX_MESSAGE_AGE = 20_000;
const SEEN_TTL = 60_000;
const ROOM_CACHE_KEY = 'miteGiftRoom';
const ROOM_CACHE_TTL = 2 * 60 * 60 * 1000;

let logBuffer: string[] = [];
let logTimer: any = null;

/** 批量上报运行节点日志到主进程，落盘到 douyin-probe.log */
export function plog(msg: string): void {
  console.log('[douyin-stream]', msg);
  logBuffer.push(msg);
  if (logTimer) return;
  logTimer = setTimeout(() => {
    const batch = logBuffer;
    logBuffer = [];
    logTimer = null;
    try {
      window.electronAPI?.probeLog(batch);
    } catch (e) {
      // 日志失败不影响取流
    }
  }, 200);
}

function fnv1a(bytes: Uint8Array): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export interface StreamStats {
  accepted: number;
  duplicates: number;
  expired: number;
  giftStart: number;
  giftEnd: number;
  bySource: { [source: string]: number };
}

export interface DouyinDispatcher {
  feedMessages(messages: proto.Message[], source: string): void;
  feedFrame(raw: Uint8Array | ArrayBuffer, source: string): void;
  feedResponse(raw: Uint8Array | ArrayBuffer, source: string): void;
  /** im/fetch 的 JSON 消息（不是 protobuf） */
  feedJsonMessages(items: any[], source: string): void;
  /** 登录与数据初始化完成前必须为 false，禁止任何取流消息进入业务层 */
  setEnabled(flag: boolean): void;
  reset(): void;
  stats: StreamStats;
}

/**
 * 跨来源哈希去重 + 时间过滤，最终只给业务层（handleChat）一条消息。
 * 礼物 ID 与其他消息分开记录，避免高频弹幕把礼物的去重窗口挤掉。
 */
export function createDouyinDispatcher(onMessage: (chat: Mess) => void): DouyinDispatcher {
  // 取流闸门：只有走完「登录 → 数据初始化」后才会被打开
  let enabled = false;
  const seenGiftMsgIds = new Map<string, number>();
  const seenAllMsgIds = new Map<string, number>();
  const stats: StreamStats = {
    accepted: 0,
    duplicates: 0,
    expired: 0,
    giftStart: 0,
    giftEnd: 0,
    bySource: {},
  };
  let lastClean = Date.now();

  const clean = (map: Map<string, number>, now: number): void => {
    map.forEach((time, key) => {
      if (now - time > SEEN_TTL) map.delete(key);
    });
  };

  const feedMessages = (messages: proto.Message[], source: string): void => {
    if (!enabled || !messages || !messages.length) return;
    const now = Date.now();
    if (now - lastClean > SEEN_TTL) {
      clean(seenGiftMsgIds, now);
      clean(seenAllMsgIds, now);
      lastClean = now;
    }

    for (const message of messages) {
      if (!message) continue;
      let method = '';
      let payload: Uint8Array;
      try {
        method = message.getMethod();
        payload = message.getPayload();
        if (!payload) continue;
      } catch (e) {
        continue;
      }

      const isGift = /gift/i.test(method);
      const meta = readMessageMeta(message);
      if (
        meta.createTime > 0 &&
        meta.createTime <= now + 60_000 &&
        now - meta.createTime > MAX_MESSAGE_AGE
      ) {
        stats.expired++;
        continue;
      }

      const key = `${method}#${fnv1a(payload)}`;
      const seen = isGift ? seenGiftMsgIds : seenAllMsgIds;
      if (seen.has(key)) {
        stats.duplicates++;
        continue;
      }
      seen.set(key, now);

      if (isGift) {
        if (meta.repeatEnd === 1) stats.giftEnd++;
        else stats.giftStart++;
      }

      stats.accepted++;
      stats.bySource[source] = (stats.bySource[source] || 0) + 1;
      // repeatEnd=1 的消息仍需交给业务层清理连击计数（giftMap），
      // 界面插入与游戏内转发由 handleChat 的 repeatEnd 守卫统一拦截。
      try {
        onMessage(handleMessage(message));
      } catch (e) {
        plog(`消息处理异常 method=${method} ${e}`);
      }
    }
  };

  return {
    feedMessages,
    setEnabled(flag: boolean) {
      enabled = flag;
      if (flag) {
        seenGiftMsgIds.clear();
        seenAllMsgIds.clear();
      }
    },
    feedFrame(raw, source) {
      if (!enabled) return;
      const decoded = decodeFrame(raw);
      if (decoded) {
        if (!decoded.messages.length && decoded.payloadType !== 'hb') {
          plog(`PushFrame 未解析出消息 source=${source} payloadType=${decoded.payloadType}`);
        }
        feedMessages(decoded.messages, source);
      } else {
        plog(`PushFrame 解码失败 source=${source}`);
      }
    },
    feedResponse(raw, source) {
      if (!enabled) return;
      const decoded = decodeResponse(raw);
      if (decoded) feedMessages(decoded.messages, source);
      else plog(`Response 解码失败 source=${source}`);
    },
    feedJsonMessages(items, source) {
      if (!enabled || !items || !items.length) return;
      const now = Date.now();
      for (const item of items) {
        const method = String(item?.common?.method || 'unknown');
        const raw = JSON.stringify(item);
        const bytes = new TextEncoder().encode(raw);
        const key = `${method}#${fnv1a(bytes)}`;
        // JSON 里 create_time 是毫秒
        const createTime = Number(item?.common?.create_time ?? item?.common?.createTime ?? 0);
        if (createTime > 0 && now - createTime > MAX_MESSAGE_AGE) {
          stats.expired++;
          continue;
        }
        const isGift = /gift/i.test(method);
        const seen = isGift ? seenGiftMsgIds : seenAllMsgIds;
        if (seen.has(key)) {
          stats.duplicates++;
          continue;
        }
        seen.set(key, now);
        const chat = handleJsonMessage(item);
        if (!chat) continue;
        if (isGift) {
          if (chat.gift.repeatEnd === 1) stats.giftEnd++;
          else stats.giftStart++;
        }
        stats.accepted++;
        stats.bySource[source] = (stats.bySource[source] || 0) + 1;
        try {
          onMessage(chat);
        } catch (e) {
          plog(`JSON 消息处理异常 method=${method} ${e}`);
        }
      }
    },
    reset() {
      seenGiftMsgIds.clear();
      seenAllMsgIds.clear();
    },
    stats,
  };
}

export interface ImFetchStats {
  count: number;
  failures: number;
  bytes: number;
  cursor: string;
}

export interface ImFetchController {
  stop(): void;
  stats: ImFetchStats;
}

export interface ImFetchOptions {
  roomId: string;
  uniqueId: string;
  signature: string;
  dispatcher: DouyinDispatcher;
  initialCursor?: string;
  /** 有消息进来时回调（用于把界面状态判定为已连通） */
  onActivity?: () => void;
}

/** 解析 im/fetch 的 JSON 响应：{"data":[...],"extra":{cursor,fetch_interval}} */
function parseImFetchJson(text: string): { messages: any[]; cursor: string; fetchInterval: number } | null {
  try {
    const obj = JSON.parse(text);
    if (!obj || !Array.isArray(obj.data)) return null;
    return {
      messages: obj.data,
      cursor: String(obj.extra?.cursor ?? obj.cursor ?? ''),
      fetchInterval: Number(obj.extra?.fetch_interval ?? obj.fetch_interval ?? 0),
    };
  } catch (e) {
    return null;
  }
}

export function buildImFetchUrl(
  roomId: string,
  uniqueId: string,
  cursor: string,
  signature: string
): string {
  const now = Date.now();
  const internalExt =
    `internal_src:dim|wss_push_room_id:${roomId}|wss_push_did:${uniqueId}|` +
    `fetch_time:${now}|seq:1|wss_info:0-${now}-0-0`;
  const params = [
    'aid=6383',
    'app_name=douyin_web',
    'version_code=180800',
    'webcast_sdk_version=1.3.0',
    'update_version_code=1.3.0',
    'compress=gzip',
    `internal_ext=${internalExt}`,
    `cursor=${cursor}`,
    'host=https://live.douyin.com',
    'live_id=1',
    'did_rule=3',
    'debug=false',
    'maxCacheMessageNumber=20',
    'endpoint=live_pc',
    'support_wrds=1',
    'im_path=/webcast/im/fetch/',
    `user_unique_id=${uniqueId}`,
    'device_platform=web',
    'cookie_enabled=true',
    'screen_width=1920',
    'screen_height=1080',
    'browser_language=zh-CN',
    'browser_platform=Win32',
    'browser_name=Mozilla',
    'browser_version=5.0%20(Windows%20NT%2010.0;%20Win64;%20x64)%20AppleWebKit/537.36%20(KHTML,%20like%20Gecko)%20Chrome/130.0.0.0%20Safari/537.36',
    'browser_online=true',
    'tz_name=Asia/Shanghai',
    'identity=audience',
    `room_id=${roomId}`,
    'heartbeatDuration=0',
    // X-Bogus 已由签名 SDK 编码过，与原 WS URL 保持一致，不再二次编码
    `signature=${signature}`,
  ];
  return `https://live.douyin.com/webcast/im/fetch/?${params.join('&')}`;
}

/** im/fetch 轮询兜底：页面 WS 被 CSP 拦截或断线时仍有消息进来 */
export function startImFetch(opts: ImFetchOptions): ImFetchController {
  let stopped = false;
  let timer: any = null;
  let cursor = opts.initialCursor || `t-${Date.now()}_r-1_d-1_u-1_h-1`;
  const stats: ImFetchStats = { count: 0, failures: 0, bytes: 0, cursor };

  const poll = async (): Promise<void> => {
    if (stopped) return;
    let delay = 2000;
    try {
      const url = buildImFetchUrl(opts.roomId, opts.uniqueId, cursor, opts.signature);
      const result = await window.electronAPI?.douyinImFetch?.(url);
      stats.count++;
      if (result?.ok && result.status === 200 && result.base64) {
        stats.bytes += result.bytes;
        const raw = base64ToBytes(result.base64);
        // JSON 响应直接走 JSON 分支，避免 protobuf 误解析出一个空的 Response
        const isJson = raw.length > 0 && raw[0] === 0x7b;
        const decoded = isJson ? null : decodeResponse(raw);
        let messageCount = 0;
        let jsonUsed = false;
        if (decoded) {
          if (decoded.cursor) cursor = decoded.cursor;
          if (decoded.fetchInterval > 0) {
            delay = Math.max(1000, Math.min(decoded.fetchInterval * 1000, 10000));
          }
          opts.dispatcher.feedMessages(decoded.messages, 'im/fetch');
          messageCount = decoded.messages.length;
        } else if (isJson) {
          // 抖音 im/fetch 实际返回 JSON（{"data":[...],"extra":{...}}），不是 protobuf Response
          const json = parseImFetchJson(new TextDecoder('utf-8').decode(raw));
          if (json) {
            jsonUsed = true;
            if (json.cursor) cursor = json.cursor;
            if (json.fetchInterval > 0) {
              delay = Math.max(1000, Math.min(json.fetchInterval, 10000));
            }
            opts.dispatcher.feedJsonMessages(json.messages, 'im/fetch');
            messageCount = json.messages.length;
            if (messageCount > 0) opts.onActivity?.();
          }
        }
        stats.failures = 0;
        if (stats.count % 50 === 0) {
          plog(
            `im/fetch 次数=${stats.count} 字节=${result.bytes} 消息=${messageCount}` +
              ` format=${decoded ? 'protobuf' : jsonUsed ? 'json' : 'unknown'} cursor=${cursor}`
          );
        }
      } else {
        stats.failures++;
        plog(`im/fetch 失败 status=${result?.status} reason=${result?.reason ?? 'empty'}`);
      }
    } catch (e) {
      stats.failures++;
      plog(`im/fetch 异常 ${e}`);
    }
    stats.cursor = cursor;
    if (stopped) return;
    if (stats.failures > 3) delay = Math.min(delay * 2, 15000);
    timer = setTimeout(poll, delay);
  };

  plog(`启动 im/fetch 轮询 roomId=${opts.roomId} uniqueId=${opts.uniqueId}`);
  poll();
  return {
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
    },
    stats,
  };
}

export interface CachedRoom {
  roomNum: string;
  roomId: string;
  uniqueId: string;
  roomTitle: string;
  avatar: string;
  savedAt: number;
}

export function readCachedRoom(roomNum?: string): CachedRoom | null {
  try {
    const raw = localStorage.getItem(ROOM_CACHE_KEY);
    if (!raw) return null;
    const room = JSON.parse(raw) as CachedRoom;
    if (!room.roomId || !room.uniqueId) return null;
    if (Date.now() - room.savedAt > ROOM_CACHE_TTL) return null;
    if (roomNum && room.roomNum !== roomNum) return null;
    return room;
  } catch (e) {
    return null;
  }
}

export function writeCachedRoom(room: Omit<CachedRoom, 'savedAt'>): void {
  try {
    localStorage.setItem(ROOM_CACHE_KEY, JSON.stringify({ ...room, savedAt: Date.now() }));
  } catch (e) {
    // localStorage 不可用时忽略
  }
}

/**
 * 解析房间信息：仅在用户点击"连接"时调用，主进程带会话 Cookie 抓直播页。
 * 抓不到（登录态结构变化 / 验证码页）时退回 2 小时内的同房间号缓存。
 */
export async function resolveRoomInfo(roomNum: string, forceRefresh = false): Promise<CachedRoom | null> {
  if (!roomNum) return null;
  if (!forceRefresh) {
    const cached = readCachedRoom(roomNum);
    if (cached) {
      plog(`房间信息命中缓存 roomId=${cached.roomId} uniqueId=${cached.uniqueId}`);
      return cached;
    }
  }
  try {
    const info = await window.electronAPI?.douyinRoomInfo?.(roomNum);
    if (info?.ok && info.roomId && info.uniqueId) {
      const room: Omit<CachedRoom, 'savedAt'> = {
        roomNum,
        roomId: info.roomId,
        uniqueId: info.uniqueId,
        roomTitle: info.roomTitle || '',
        avatar: info.avatar || '',
      };
      writeCachedRoom(room);
      plog(`房间信息解析成功 roomNum=${roomNum} roomId=${room.roomId} uniqueId=${room.uniqueId}`);
      return { ...room, savedAt: Date.now() };
    }
    plog(`房间信息解析失败 roomNum=${roomNum} reason=${info?.reason ?? 'empty'}`);
  } catch (e) {
    plog(`房间信息请求失败 ${e}`);
  }
  return readCachedRoom(roomNum);
}

/** 从页面 WS 地址里取 roomId / uniqueId，兼容 wss_push_room_id / wss_push_did 两种写法 */
export function parseWsParams(url: string): { roomId: string; uniqueId: string } | null {
  try {
    const parsed = new URL(url);
    let roomId = parsed.searchParams.get('room_id') || '';
    let uniqueId = parsed.searchParams.get('user_unique_id') || '';
    const internalExt = parsed.searchParams.get('internal_ext') || '';
    if (!roomId) {
      const found = internalExt.match(/wss_push_room_id:(\d+)/);
      if (found) roomId = found[1];
    }
    if (!uniqueId) {
      const found = internalExt.match(/wss_push_did:(\d+)/);
      if (found) uniqueId = found[1];
    }
    return roomId && uniqueId ? { roomId, uniqueId } : null;
  } catch (e) {
    return null;
  }
}

export async function checkCookieStatus(quiet = false): Promise<DouyinCookieStatus | null> {
  try {
    const status = await window.electronAPI?.douyinCookieStatus?.();
    if (status && !quiet) {
      plog(`登录状态 loggedIn=${status.loggedIn} count=${status.count} names=${status.names.join(',')}`);
      if (!status.loggedIn) {
        plog(
          '未登录抖音：缺 sessionid / sid_guard 等登录 Cookie，' +
            '服务端通常不会向该连接推送 WebcastGiftMessage（礼物消息）'
        );
      }
    }
    return status ?? null;
  } catch (e) {
    return null;
  }
}
