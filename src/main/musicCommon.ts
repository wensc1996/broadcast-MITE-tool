import { net, session } from 'electron';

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

export interface MusicPlayUrlResult {
  ok: boolean;
  url: string;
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
  playUrl(song: MusicSong): Promise<MusicPlayUrlResult>;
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

/** 带默认 session Cookie 的 GET，所有音乐平台共用 */
export function httpGet(
  url: string,
  referer: string,
  extraHeaders: Record<string, string> = {},
  timeoutMs = 15000
): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    const request = net.request({
      method: 'GET',
      url,
      session: session.defaultSession,
      useSessionCookies: true,
      headers: { 'User-Agent': UA, Referer: referer, ...extraHeaders },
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
  });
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
  const start = text.indexOf('(');
  const end = text.lastIndexOf(')');
  const body = start >= 0 && end > start ? text.slice(start + 1, end) : text;
  return JSON.parse(body);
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
