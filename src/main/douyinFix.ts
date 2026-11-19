import { app, BrowserWindow, ipcMain, net, session } from 'electron';
import { appendFileSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';

/**
 * 抖音取流修复（对应《直播互动工具修复记录_2026-11-08》giftfix-2 / g8 的源码实现）
 *
 * 源码版本不再手工改打包产物，逻辑全部落在 src 里，重新 build 后随 bundle 一起生效。
 */

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

export interface DouyinRoomInfo {
  roomId: string;
  uniqueId: string;
  roomTitle: string;
  roomUserCount: string;
  avatar: string;
}

export interface DouyinRoomInfoResult extends DouyinRoomInfo {
  ok: boolean;
}

export interface DouyinFetchResult {
  ok: boolean;
  status: number;
  base64: string;
  bytes: number;
  reason?: string;
}

export interface DouyinFixHooks {
  getMainWindow: () => BrowserWindow | undefined;
  openDouyinWindow: (url: string) => void;
}

let logFilePath = '';
let hooks: DouyinFixHooks | null = null;

function getLogFile(): string {
  if (!logFilePath) {
    const dir = app.getPath('userData');
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    logFilePath = join(dir, 'douyin-probe.log');
  }
  return logFilePath;
}

/** 关键事件落盘，日志位置：%APPDATA%/mite-broadcast-tool/douyin-probe.log */
export function probeLog(msg: string): void {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  try {
    appendFileSync(getLogFile(), line, 'utf-8');
  } catch (e) {
    // 日志失败不能影响取流
  }
  console.log('[douyin-probe]', msg);
}

function sendToMainWindow(channel: string, payload: any): void {
  const win = hooks?.getMainWindow();
  if (win && !win.isDestroyed()) {
    win.webContents.send(channel, payload);
  }
}

/**
 * 从直播页 HTML 中解析 roomId / user_unique_id。
 *
 * 原实现依赖固定的 __pace_f 正则与 info[3].state 层级，登录态下 DOM/接口结构变化就会失败。
 * 这里改为：还原 RSC 字符串 → JSON 解析 → 递归查找任意层级的 roomStore / userStore，
 * 最后再用正则兜底，避免"已登录反而收不到消息"。
 */
export function parseRoomPageInfo(html: string): DouyinRoomInfo | null {
  if (!html) return null;

  const candidates: string[] = [];
  const pushReg = /self\.__pace_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\s*\]\)/g;
  let match: RegExpExecArray | null;
  while ((match = pushReg.exec(html)) !== null) {
    try {
      candidates.push(JSON.parse('"' + match[1] + '"'));
    } catch (e) {
      // 该段不是完整 JSON 字符串，跳过
    }
  }

  const states: any[] = [];
  const collect = (value: any, depth: number): void => {
    if (!value || typeof value !== 'object' || depth > 6) return;
    if (value.roomStore || value.userStore) states.push(value);
    if (value.state && typeof value.state === 'object') states.push(value.state);
    if (value.initialState && typeof value.initialState === 'object') states.push(value.initialState);
    if (Array.isArray(value)) {
      for (const item of value) collect(item, depth + 1);
    } else {
      const keys = Object.keys(value);
      for (const key of keys) {
        if (typeof value[key] === 'object') collect(value[key], depth + 1);
      }
    }
  };

  const REGLIST: { reg: RegExp; str: string }[] = [
    { reg: /\\{1,7}"/g, str: '"' },
    { reg: /"\{/g, str: '{' },
    { reg: /\}"/g, str: '}' },
    { reg: /"\[/g, str: '[' },
    { reg: /\]"/g, str: ']' },
    { reg: /\\n/g, str: '' },
  ];

  for (let raw of candidates) {
    if (!raw.includes('roomStore') && !raw.includes('user_unique_id')) continue;
    const variants: string[] = [raw];
    // 去掉 RSC 行前缀（形如 "b:[...]"）与尾部换行
    const withoutPrefix = raw.replace(/^\s*[0-9a-zA-Z]+:/, '').trim();
    if (withoutPrefix !== raw) variants.push(withoutPrefix);
    // 兼容多层转义的旧页面结构
    let unescaped = withoutPrefix;
    for (const item of REGLIST) unescaped = unescaped.replace(item.reg, item.str);
    variants.push(unescaped);

    for (const variant of variants) {
      try {
        collect(JSON.parse(variant), 0);
      } catch (e) {
        // 尝试下一种形式
      }
    }
  }

  for (const state of states) {
    const roomInfo = state?.roomStore?.roomInfo;
    const odin = state?.userStore?.odin;
    const roomId = roomInfo?.roomId;
    const uniqueId = odin?.user_unique_id;
    if (roomId && uniqueId) {
      return {
        roomId: String(roomId),
        uniqueId: String(uniqueId),
        roomTitle: String(roomInfo?.room?.title ?? ''),
        roomUserCount: String(roomInfo?.room?.user_count_str ?? ''),
        avatar: String(roomInfo?.anchor?.avatar_thumb?.url_list?.[0] ?? ''),
      };
    }
  }

  // 兜底：结构完全变化时直接找关键字段（兼容转义后的 \"roomId\":\"123\" 形式）
  const roomIdMatch = html.match(/roomId\\*["']?\s*[:=]\\*["']?\s*(\d{15,25})/);
  const uniqueIdMatch = html.match(/user_unique_id\\*["']?\s*[:=]\\*["']?\s*(\d{10,25})/);
  if (roomIdMatch && uniqueIdMatch) {
    return {
      roomId: roomIdMatch[1],
      uniqueId: uniqueIdMatch[1],
      roomTitle: '',
      roomUserCount: '',
      avatar: '',
    };
  }
  return null;
}

interface HttpResponse {
  status: number;
  body: Buffer;
}

function httpGet(url: string, timeoutMs: number = 15000): Promise<HttpResponse> {
  return new Promise((resolve, reject) => {
    const request = net.request({
      method: 'GET',
      url,
      session: session.defaultSession,
      useSessionCookies: true,
      headers: { 'User-Agent': UA, Referer: 'https://live.douyin.com/' },
    });
    let finished = false;
    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      try {
        request.abort();
      } catch (e) {
        // ignore
      }
      reject(new Error('request timeout'));
    }, timeoutMs);

    request.on('response', (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      response.on('end', () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        resolve({ status: response.statusCode, body: Buffer.concat(chunks) });
      });
      response.on('error', (error) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        reject(error);
      });
    });
    request.on('error', (error) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      reject(error);
    });
    request.end();
  });
}

/** 主进程直接请求直播页并解析房间信息（渲染层 IPC 与页面抓取兜底共用） */
export async function fetchRoomInfo(roomNum: string): Promise<DouyinRoomInfo | null> {
  const { status, body } = await httpGet(`https://live.douyin.com/${encodeURIComponent(String(roomNum))}`);
  const info = parseRoomPageInfo(body.toString('utf-8'));
  probeLog(
    `douyin-room-info roomNum=${roomNum} status=${status} bytes=${body.length} found=${!!info}` +
      (info ? ` roomId=${info.roomId} uniqueId=${info.uniqueId}` : '')
  );
  return info;
}

let cachedCookies: any[] = [];
let lastCookieRead = 0;

async function readSessionCookies(): Promise<any[]> {
  if (Date.now() - lastCookieRead < 5000 && cachedCookies.length) return cachedCookies;
  const byUrl = await session.defaultSession.cookies.get({ url: 'https://live.douyin.com/' });
  const byDomain = await session.defaultSession.cookies.get({ domain: 'douyin.com' });
  const merged = new Map<string, any>();
  for (const cookie of byUrl.concat(byDomain)) {
    merged.set(`${cookie.name}|${cookie.domain}`, cookie);
  }
  cachedCookies = Array.from(merged.values());
  lastCookieRead = Date.now();
  return cachedCookies;
}

/** 实时读取登录 Cookie（绕过缓存），供登录窗口自动关窗轮询使用 */
export async function isDouyinLoggedIn(): Promise<boolean> {
  try {
    const byUrl = await session.defaultSession.cookies.get({ url: 'https://live.douyin.com/' });
    const byDomain = await session.defaultSession.cookies.get({ domain: 'douyin.com' });
    const names = new Set(byUrl.concat(byDomain).map((cookie) => cookie.name));
    return names.has('sessionid') || names.has('sid_guard');
  } catch {
    return false;
  }
}

/**
 * 只对 im/fetch 的 HTTP 请求做 Cookie 全量合并。
 * wss 握手完全交给 Chromium：实测把 sessionid / sid_guard 等 host-only 登录 Cookie
 * 注入 webcast3-ws-web-hl.douyin.com 的握手头，会被抖音网关直接断开（close code=1006），
 * 即使把头压到 1.4KB 也一样。登录态下的礼物消息由 im/fetch 这一路兜底。
 */
async function buildCookieHeader(headers: Record<string, string | string[]>): Promise<string> {
  let existing = '';
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() !== 'cookie') continue;
    const value = headers[key];
    existing += (Array.isArray(value) ? value.join('; ') : value || '') + '; ';
  }

  const cookieMap = new Map<string, string>();
  for (const part of existing.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) cookieMap.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
  }

  const cookies = await readSessionCookies();
  for (const cookie of cookies) {
    if (!cookie.name || !cookie.value) continue;
    cookieMap.set(cookie.name, cookie.value);
  }

  const merged: string[] = [];
  cookieMap.forEach((value, key) => merged.push(`${key}=${value}`));
  return merged.join('; ');
}

function installCookieMerge(): void {
  // filter 只匹配 HTTP(S) 的 im/fetch，wss 握手根本不进入这个 handler
  session.defaultSession.webRequest.onBeforeSendHeaders(
    {
      urls: [
        'https://*.douyin.com/webcast/im/fetch/*',
        'http://*.douyin.com/webcast/im/fetch/*',
      ],
    },
    (details, callback) => {
      buildCookieHeader(details.requestHeaders)
        .then((cookie) => {
          const headers: Record<string, string | string[]> = {};
          for (const key of Object.keys(details.requestHeaders)) {
            if (key.toLowerCase() !== 'cookie') headers[key] = details.requestHeaders[key];
          }
          headers['Cookie'] = [cookie];
          callback({ requestHeaders: headers });
        })
        .catch((error) => {
          probeLog(`Cookie合并失败 ${error}`);
          callback({ requestHeaders: details.requestHeaders });
        });
    }
  );
}

/**
 * CDP 抓帧：抖音直播页自身的 WebSocket 可能被 CSP 拦截或断线，
 * 把 /webcast/im/push 的二进制帧转发给渲染层，作为第三路取流来源。
 */
export function attachDouyinTap(win: BrowserWindow): void {
  const wc: any = win.webContents;
  if (!wc || wc.__miteDouyinTapAttached) return;

  const enable = (): void => {
    try {
      if (!wc.debugger.isAttached()) wc.debugger.attach('1.3');
      const pending = wc.debugger.sendCommand('Network.enable');
      if (pending && typeof pending.catch === 'function') {
        pending.catch((error: any) => probeLog(`Network.enable 失败 ${error}`));
      }
      wc.__miteDouyinTapAttached = true;
    } catch (error) {
      wc.__miteDouyinTapAttached = false;
      probeLog(`CDP attach 失败 ${error}`);
    }
  };

  const wsUrls = new Map<string, string>();
  enable();

  wc.debugger.on('message', (_event: any, method: string, params: any) => {
    try {
      if (method === 'Network.webSocketCreated') {
        const url: string = params?.url || '';
        if (url.includes('/webcast/im/push')) {
          wsUrls.set(params.requestId, url);
          sendToMainWindow('douyin-ws-url', url);
          probeLog(`页面WS url=${url.slice(0, 160)}`);
        }
      } else if (method === 'Network.webSocketFrameReceived') {
        const url = wsUrls.get(params?.requestId);
        if (!url || !url.includes('/webcast/im/push')) return;
        const frame = params?.response;
        if (frame?.opcode === 2 && frame?.payloadData) {
          sendToMainWindow('douyin-tapped-frame', frame.payloadData);
        }
      } else if (method === 'Network.webSocketClosed' || method === 'Network.webSocketFrameError') {
        wsUrls.delete(params?.requestId);
      }
    } catch (error) {
      probeLog(`CDP 帧处理失败 ${error}`);
    }
  });

  wc.debugger.on('detach', (_event: any, reason: string) => {
    wc.__miteDouyinTapAttached = false;
    wsUrls.clear();
    probeLog(`CDP detach reason=${reason}`);
  });

  wc.on('did-finish-load', () => {
    enable();
  });

  wc.once('destroyed', () => {
    wsUrls.clear();
    wc.__miteDouyinTapAttached = false;
  });
}

/**
 * 只清除抖音相关的 Cookie（含各子域），不动工具自身账号 / 房间号等本地存储。
 * 供开发环境的「清除抖音用户信息」按钮使用，用来重新验证登录流程。
 */
async function clearDouyinCookies(): Promise<{ ok: boolean; removed: number; remaining: number; reason?: string }> {
  try {
    const urls = [
      'https://live.douyin.com/',
      'https://douyin.com/',
      'https://www.douyin.com/',
      'https://webcast3-ws-web-hl.douyin.com/',
    ];
    const seen = new Set<string>();
    let removed = 0;
    for (const url of urls) {
      const cookies = await session.defaultSession.cookies.get({ url });
      for (const cookie of cookies) {
        const key = `${cookie.name}|${cookie.domain}|${cookie.path}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const host = String(cookie.domain || 'douyin.com').replace(/^\./, '');
        try {
          await session.defaultSession.cookies.remove(`https://${host}${cookie.path || '/'}`, cookie.name);
          removed++;
        } catch (error) {
          probeLog(`删除抖音 Cookie 失败 ${cookie.name}: ${error}`);
        }
      }
    }
    let remaining = (await session.defaultSession.cookies.get({ domain: 'douyin.com' })).length;
    if (remaining > 0) {
      // 保证能真正回到未登录态；开发环境下其它站点没有需要保留的 Cookie
      probeLog(`清除抖音用户信息：仍有 ${remaining} 条，执行 cookies 全量清理兜底`);
      await session.defaultSession.clearStorageData({ storages: ['cookies'] });
      remaining = (await session.defaultSession.cookies.get({ domain: 'douyin.com' })).length;
    }
    return { ok: true, removed, remaining };
  } catch (error) {
    return { ok: false, removed: 0, remaining: 0, reason: String(error) };
  }
}

/** 注册 IPC / Cookie 合并 / 日志通道，在 app.whenReady 之后调用 */
export function installDouyinFix(fixHooks: DouyinFixHooks): void {
  hooks = fixHooks;

  ipcMain.on('probe-log', (_event, messages: string | string[]) => {
    const list = Array.isArray(messages) ? messages : [messages];
    for (const msg of list) probeLog(String(msg));
  });

  ipcMain.handle('douyin-cookie-status', async () => {
    try {
      const cookies = await readSessionCookies();
      const names = cookies.map((cookie) => cookie.name);
      return {
        count: cookies.length,
        names,
        loggedIn: names.includes('sessionid') || names.includes('sid_guard'),
      };
    } catch (error) {
      return { count: 0, names: [], loggedIn: false, reason: String(error) };
    }
  });

  ipcMain.handle('clear-douyin-session', async () => {
    const result = await clearDouyinCookies();
    probeLog(
      `清除抖音用户信息 removed=${result.removed} remaining=${result.remaining}` +
        ` ok=${result.ok}${result.reason ? ` ${result.reason}` : ''}`
    );
    // 让下一次 douyinCookieStatus 立即读到最新 Cookie
    lastCookieRead = 0;
    cachedCookies = [];
    return result;
  });

  ipcMain.handle('douyin-room-info', async (_event, roomNum: string): Promise<any> => {
    try {
      const info = await fetchRoomInfo(String(roomNum));
      if (!info) return { ok: false, reason: 'no-room-info' };
      return { ok: true, ...info };
    } catch (error) {
      probeLog(`douyin-room-info 失败 roomNum=${roomNum} ${error}`);
      return { ok: false, reason: String(error) };
    }
  });

  ipcMain.handle('douyin-im-fetch', async (_event, url: string): Promise<DouyinFetchResult> => {
    try {
      const { status, body } = await httpGet(String(url), 15000);
      return { ok: true, status, base64: body.toString('base64'), bytes: body.length };
    } catch (error) {
      return { ok: false, status: 0, base64: '', bytes: 0, reason: String(error) };
    }
  });

  ipcMain.on('open-douyin-login', () => {
    hooks?.openDouyinWindow('https://live.douyin.com/');
  });

  installCookieMerge();
}
