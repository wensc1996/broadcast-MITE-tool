import { net, session } from 'electron';
import { get as nodeHttpsGet } from 'node:https';
import { get as nodeHttpGet } from 'node:http';

export type MusicPlatformId = 'qq' | 'netease' | 'kugou';

export interface MusicSong {
  id: string;
  name: string;
  singer: string;
  album: string;
  duration: number;
  extra?: Record<string, string>;
}

export interface MusicSearchResult {
  ok: boolean;
  songs: MusicSong[];
  reason?: string;
}

export interface MusicPlaylist {
  id: string;
  name: string;
  count: number;
  cover?: string;
  /** 歌单分类：自建 / 收藏（「我喜欢」归入自建） */
  source?: 'created' | 'collected';
}

export interface MusicPlaylistResult {
  ok: boolean;
  playlists: MusicPlaylist[];
  reason?: string;
}

export interface MusicPlaylistSongsResult {
  ok: boolean;
  songs: MusicSong[];
  reason?: string;
}

export interface MusicPlayUrlResult {
  ok: boolean;
  url: string;
  reason?: string;
}

export interface MusicLyricResult {
  ok: boolean;
  /** 原始 LRC 文本（含时间轴），由渲染层解析并高亮 */
  lyric: string;
  /** 翻译歌词 LRC 文本，可能为空 */
  trans: string;
  reason?: string;
}

export interface MusicCookieStatus {
  ok: boolean;
  count: number;
  names: string[];
  loggedIn: boolean;
  account: string;
  reason?: string;
  /** 诊断信息：便于判断登录态识别失败是缺 uin 还是缺 skey */
  hasUin?: boolean;
  hasSkey?: boolean;
  cookieDomains?: string[];
}

export interface MusicClearResult {
  ok: boolean;
  removed: number;
  reason?: string;
}

export interface MusicPlatformAdapter {
  id: MusicPlatformId;
  name: string;
  loginUrl: string;
  referer: string;
  status(): Promise<MusicCookieStatus>;
  search(keyword: string): Promise<MusicSearchResult>;
  playlists(): Promise<MusicPlaylistResult>;
  playlistSongs(id: string): Promise<MusicPlaylistSongsResult>;
  playUrl(song: MusicSong): Promise<MusicPlayUrlResult>;
  lyric(song: MusicSong): Promise<MusicLyricResult>;
  importCookie(cookieString: string): Promise<MusicCookieStatus>;
  clearSession(): Promise<MusicClearResult>;
}

export const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ' +
  'Chrome/126.0.0.0 Safari/537.36';

export interface HttpResult {
  status: number;
  text: string;
}

/** 从默认 session 读取指定 URL 的 Cookie，拼成原生请求可用的 Cookie 头 */
async function cookieHeaderFor(url: string): Promise<string> {
  try {
    const parsed = new URL(url);
    const parts = parsed.hostname.split('.');
    const domain = parts.length >= 2 ? parts.slice(-2).join('.') : parsed.hostname;
    const cookies = await readCookies(`${parsed.protocol}//${parsed.host}/`, domain);
    return cookies
      .filter((cookie) => cookie.name && cookie.value)
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join('; ');
  } catch (error) {
    return '';
  }
}

/**
 * 用 Node 原生网络栈重试 GET。
 * Electron 的 net.request 走 Chromium 网络栈，个别音乐接口会被 webRequest/策略拦截
 * 并报 net::ERR_BLOCKED_BY_CLIENT；此时用原生 http/https 携带同样的 Cookie 重试。
 */
function nodeHttpFallback(
  url: string,
  headers: Record<string, string>,
  timeoutMs: number
): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const getter = parsed.protocol === 'https:' ? nodeHttpsGet : nodeHttpGet;
    const request = getter(url, { headers }, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      response.on('end', () => resolve({ status: response.statusCode || 0, text: Buffer.concat(chunks).toString('utf-8') }));
      response.on('error', (error) => reject(error));
    });
    request.setTimeout(timeoutMs, () => request.destroy(new Error('request timeout')));
    request.on('error', (error) => reject(error));
  });
}

/** 带默认 session Cookie 的 GET，所有音乐平台共用；被 Chromium 拦截时自动用原生栈重试 */
export async function httpGet(
  url: string,
  referer: string,
  extraHeaders: Record<string, string> = {},
  timeoutMs = 15000
): Promise<HttpResult> {
  const headers = { 'User-Agent': UA, Referer: referer, ...extraHeaders };
  const electronResult = await new Promise<HttpResult>((resolve, reject) => {
    const request = net.request({
      method: 'GET',
      url,
      session: session.defaultSession,
      useSessionCookies: true,
      headers,
    });
    let finished = false;
    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      try {
        request.abort();
      } catch (error) {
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
        resolve({ status: response.statusCode, text: Buffer.concat(chunks).toString('utf-8') });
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
  }).catch((error) => error as Error);

  if (electronResult instanceof Error) {
    const cookie = await cookieHeaderFor(url);
    const fallbackHeaders = cookie ? { ...headers, Cookie: cookie } : headers;
    try {
      return await nodeHttpFallback(url, fallbackHeaders, timeoutMs);
    } catch (fallbackError) {
      throw electronResult;
    }
  }
  return electronResult;
}

export interface SimpleCookie {
  name: string;
  value: string;
  domain?: string;
  path?: string;
}

/** 同时按多个 URL / 域名读取，兼容 host-only、域 Cookie 以及主域/子域分散存储 */
export async function readCookies(
  url: string,
  domain: string,
  extraUrls: string[] = []
): Promise<SimpleCookie[]> {
  const urls = [url, ...extraUrls];
  const domains = [domain, `.${domain}`];
  const batches = await Promise.all(
    [
      ...urls.map((item) => session.defaultSession.cookies.get({ url: item }).catch(() => [])),
      ...domains.map((item) => session.defaultSession.cookies.get({ domain: item }).catch(() => [])),
    ]
  );
  const merged = new Map<string, SimpleCookie>();
  for (const batch of batches) {
    for (const cookie of batch as SimpleCookie[]) {
      if (!cookie?.name) continue;
      merged.set(`${cookie.name}|${cookie.domain || ''}`, cookie);
    }
  }
  return Array.from(merged.values());
}

export function findCookie(cookies: SimpleCookie[], name: string): SimpleCookie | undefined {
  return cookies.find((cookie) => cookie.name === name && Boolean(cookie.value));
}

/** 按多个候选名查找首个非空 Cookie，可优先指定域名 */
export function findCookieByNames(
  cookies: SimpleCookie[],
  names: string[],
  preferredDomainPattern?: RegExp
): SimpleCookie | undefined {
  const candidates = cookies.filter((cookie) => names.includes(cookie.name) && Boolean(cookie.value));
  if (preferredDomainPattern) {
    const preferred = candidates.find((cookie) => preferredDomainPattern.test(cookie.domain || ''));
    if (preferred) return preferred;
  }
  return candidates[0];
}

export function parseJsonp(text: string): any {
  const trimmed = String(text || '').trim();
  if (!trimmed) throw new Error('空响应');
  // 很多 QQ 接口传了 format=json 后返回纯 JSON；若歌名里含括号，
  // 直接用 indexOf('(')/lastIndexOf(')') 截取会错位，因此先尝试整体解析。
  try {
    return JSON.parse(trimmed);
  } catch (error) {
    const start = trimmed.indexOf('(');
    const end = trimmed.lastIndexOf(')');
    const body = start >= 0 && end > start ? trimmed.slice(start + 1, end) : trimmed;
    return JSON.parse(body);
  }
}

/** QQ 音乐 Web CSRF token */
export function getGTK(skey: string): number {
  let hash = 5381;
  for (let i = 0; i < skey.length; i++) {
    hash += (hash << 5) + skey.charCodeAt(i);
  }
  return hash & 0x7fffffff;
}

export async function importCookies(url: string, domain: string, cookieString: string): Promise<void> {
  const pairs = String(cookieString || '')
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean);
  for (const pair of pairs) {
    const index = pair.indexOf('=');
    if (index <= 0) continue;
    const name = pair.slice(0, index).trim();
    const value = pair.slice(index + 1).trim();
    if (!name || !value) continue;
    await session.defaultSession.cookies.set({
      url,
      domain: `.${domain}`,
      path: '/',
      name,
      value,
      secure: url.startsWith('https'),
      httpOnly: false,
    });
  }
}

export async function clearCookies(domain: string): Promise<MusicClearResult> {
  try {
    const all = await readCookies(`https://${domain}/`, domain);
    const seen = new Set<string>();
    const cookies = all.filter((cookie) => {
      const key = `${cookie.name}|${cookie.domain}|${cookie.path}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    let removed = 0;
    for (const cookie of cookies as SimpleCookie[]) {
      const host = String(cookie.domain || domain).replace(/^\./, '');
      try {
        await session.defaultSession.cookies.remove(`https://${host}${cookie.path || '/'}`, cookie.name);
        removed++;
      } catch (error) {
        // ignore single cookie failure
      }
    }
    return { ok: true, removed };
  } catch (error) {
    return { ok: false, removed: 0, reason: String(error) };
  }
}
