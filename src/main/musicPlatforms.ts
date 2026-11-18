import { BrowserWindow, ipcMain, session } from 'electron';
import {
  clearCookies,
  findCookie,
  findCookieByNames,
  getGTK,
  httpGet,
  importCookies,
  parseJsonp,
  readCookies,
  UA,
} from './musicCommon';
import type {
  MusicClearResult,
  MusicCookieStatus,
  MusicPlatformAdapter,
  MusicPlatformId,
  MusicPlayUrlResult,
  MusicSearchResult,
  MusicSong,
} from './musicCommon';

/** 三个音乐平台的适配器，统一提供登录态 / 搜索 / 播放地址能力 */

const QQ_URL = 'https://y.qq.com/';
const NETEASE_URL = 'https://music.163.com/';
const KUGOU_URL = 'https://www.kugou.com/';

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch (error) {
    return value;
  }
}

/** QQ 登录后 uin / p_skey 可能散落在 qq.com 的多个子域，统一读取并择优 */
async function readQqCookies() {
  return readCookies(QQ_URL, 'qq.com', [
    'https://qq.com/',
    'https://u.y.qq.com/',
    'https://c.y.qq.com/',
    'https://graph.qq.com/',
  ]);
}

function pickQqUin(cookies: Awaited<ReturnType<typeof readQqCookies>>): string {
  const candidates = cookies
    .filter((cookie) => ['uin', 'p_uin', 'uid'].includes(cookie.name) && cookie.value)
    .map((cookie) => ({
      cookie,
      value: String(cookie.value).replace(/^o/i, '').replace(/\D/g, ''),
    }))
    .filter((item) => item.value && Number(item.value) > 0);
  const preferred = candidates.find((item) => /y\.qq\.com/.test(item.cookie.domain || ''));
  return (preferred || candidates[0])?.value || '';
}

function pickQqSkey(cookies: Awaited<ReturnType<typeof readQqCookies>>): string {
  const cookie =
    findCookieByNames(cookies, ['qqmusic_key', 'qm_keyst'], /\.qq\.com/) ||
    findCookieByNames(cookies, ['p_skey', 'skey'], /\.qq\.com/);
  return cookie?.value || '';
}

const qq: MusicPlatformAdapter = {
  id: 'qq',
  name: 'QQ 音乐',
  loginUrl: QQ_URL,
  referer: QQ_URL,

  async status(): Promise<MusicCookieStatus> {
    try {
      const cookies = await readQqCookies();
      const uin = pickQqUin(cookies);
      const skey = pickQqSkey(cookies);
      const loggedIn = Boolean(uin && skey);
      console.log(`[qq-status] cookies=${cookies.length} uin=${uin || '(none)'} skey=${skey ? 'yes' : 'no'}`);
      return {
        ok: true,
        count: cookies.length,
        names: cookies.map((cookie) => cookie.name),
        loggedIn,
        account: uin,
        hasUin: Boolean(uin),
        hasSkey: Boolean(skey),
        cookieDomains: Array.from(new Set(cookies.map((cookie) => cookie.domain || ''))),
        reason: loggedIn
          ? undefined
          : `检测到 ${cookies.length} 条 QQ 域名 Cookie，但缺少 ${!uin ? 'uin ' : ''}${!skey ? 'qqmusic_key/qm_keyst/p_skey' : ''}`.trim(),
      };
    } catch (error) {
      return { ok: false, count: 0, names: [], loggedIn: false, account: '', reason: String(error) };
    }
  },

  async search(keyword: string): Promise<MusicSearchResult> {
    try {
      const url =
        'https://c.y.qq.com/soso/fcgi-bin/client_search_cp?aggr=1&cr=1&flag_qc=0&p=1&n=10&w=' +
        encodeURIComponent(String(keyword || '').trim());
      const { status, text } = await httpGet(url, this.referer);
      if (status !== 200) return { ok: false, songs: [], reason: `HTTP ${status}` };
      const json = parseJsonp(text);
      if (json?.code !== 0) return { ok: false, songs: [], reason: `search code ${json?.code}` };
      const list: any[] = json?.data?.song?.list || [];
      const songs: MusicSong[] = list
        .filter((item) => item?.songmid)
        .map((item) => ({
          id: String(item.songmid),
          name: String(item.songname || ''),
          singer: Array.isArray(item.singer) ? item.singer.map((s: any) => s.name).join(' / ') : '',
          album: String(item.albumname || ''),
          duration: Number(item.interval || 0),
        }));
      return { ok: true, songs };
    } catch (error) {
      return { ok: false, songs: [], reason: String(error) };
    }
  },

  async playUrl(song: MusicSong): Promise<MusicPlayUrlResult> {
    try {
      const cookies = await readQqCookies();
      const uin = pickQqUin(cookies);
      const skey = pickQqSkey(cookies);
      if (!uin || !skey) {
        return {
          ok: false,
          url: '',
          reason: `未识别到 QQ 音乐登录态（uin=${uin || '缺失'}, skey=${skey ? '存在' : '缺失'}），请重新登录或导入 Cookie`,
        };
      }

      const gtk = getGTK(skey);
      const guid = findCookie(cookies, 'guid')?.value || uin || '10000';
      const data = {
        comm: {
          ct: 24,
          cv: 0,
          uin: Number(uin) || 0,
          authst: skey,
          format: 'json',
          platform: 'yqq.json',
          g_tk: gtk,
          g_tk_new_20200303: gtk,
        },
        req_0: {
          module: 'vkey.GetVkeyServer',
          method: 'CgiGetVkey',
          param: { guid, songmid: [song.id], songtype: [0], uin, loginflag: 1, platform: '20' },
        },
      };
      const params = new URLSearchParams({
        '-': 'getplaysongvkey',
        g_tk: String(gtk),
        g_tk_new_20200303: String(gtk),
        loginUin: uin,
        hostUin: '0',
        format: 'json',
        inCharset: 'utf8',
        outCharset: 'utf-8',
        notice: '0',
        platform: 'yqq.json',
        needNewCode: '0',
        data: JSON.stringify(data),
      });
      const { status, text } = await httpGet(
        `https://u.y.qq.com/cgi-bin/musicu.fcg?${params.toString()}`,
        this.referer
      );
      if (status !== 200) return { ok: false, url: '', reason: `HTTP ${status}` };
      const json = JSON.parse(text);
      const vkeyData = json?.req_0?.data || {};
      const info = (vkeyData.midurlinfo || [])[0] || {};
      const purl = String(info.purl || '');
      if (!purl) {
        return { ok: false, url: '', reason: `无法获取播放地址（result=${info.result ?? 'unknown'}），请确认已登录且歌曲可用` };
      }
      const sip = String((vkeyData.sip || [])[0] || 'https://aqqmusic.tc.qq.com/');
      return { ok: true, url: /^https?:\/\//i.test(purl) ? purl : `${sip}${purl}` };
    } catch (error) {
      return { ok: false, url: '', reason: String(error) };
    }
  },

  importCookie(cookieString: string): Promise<MusicCookieStatus> {
    return importCookies(QQ_URL, 'qq.com', cookieString).then(() => this.status());
  },
  clearSession(): Promise<MusicClearResult> {
    return clearCookies('qq.com');
  },
};

const netease: MusicPlatformAdapter = {
  id: 'netease',
  name: '网易云音乐',
  loginUrl: NETEASE_URL,
  referer: NETEASE_URL,

  async status(): Promise<MusicCookieStatus> {
    try {
      const cookies = await readCookies(NETEASE_URL, 'music.163.com');
      const musicU = findCookie(cookies, 'MUSIC_U')?.value || '';
      const account =
        findCookie(cookies, 'MUSIC_N')?.value || findCookie(cookies, 'MUSIC_U_ID')?.value || '';
      return {
        ok: true,
        count: cookies.length,
        names: cookies.map((cookie) => cookie.name),
        loggedIn: Boolean(musicU),
        account: safeDecode(account),
      };
    } catch (error) {
      return { ok: false, count: 0, names: [], loggedIn: false, account: '', reason: String(error) };
    }
  },

  async search(keyword: string): Promise<MusicSearchResult> {
    try {
      const url =
        'https://music.163.com/api/cloudsearch/pc?s=' +
        encodeURIComponent(String(keyword || '').trim()) +
        '&type=1&offset=0&limit=10';
      const { status, text } = await httpGet(url, this.referer);
      if (status !== 200) return { ok: false, songs: [], reason: `HTTP ${status}` };
      const json = JSON.parse(text);
      if (json?.code !== 200) return { ok: false, songs: [], reason: `search code ${json?.code}` };
      const list: any[] = json?.result?.songs || [];
      const songs: MusicSong[] = list
        .filter((item) => item?.id)
        .map((item) => ({
          id: String(item.id),
          name: String(item.name || ''),
          singer: Array.isArray(item.ar) ? item.ar.map((a: any) => a.name).join(' / ') : '',
          album: String(item.al?.name || ''),
          duration: Number(item.dt || 0) / 1000,
        }));
      return { ok: true, songs };
    } catch (error) {
      return { ok: false, songs: [], reason: String(error) };
    }
  },

  async playUrl(song: MusicSong): Promise<MusicPlayUrlResult> {
    try {
      const loginStatus = await this.status();
      if (!loginStatus.loggedIn) {
        return {
          ok: false,
          url: '',
          reason: '网易云音乐未登录：请切换到「网易云音乐」Tab 打开登录窗口完成登录，再点歌（code=-110 表示游客无权播放）',
        };
      }
      const url =
        'https://music.163.com/api/song/enhance/player/url?id=' +
        encodeURIComponent(song.id) +
        '&ids=' +
        encodeURIComponent(`[${song.id}]`) +
        '&br=320000';
      const { status, text } = await httpGet(url, this.referer);
      if (status !== 200) return { ok: false, url: '', reason: `HTTP ${status}` };
      const json = JSON.parse(text);
      const info = (json?.data || [])[0] || {};
      if (!info.url) {
        return { ok: false, url: '', reason: `无法获取播放地址（code=${info.code ?? 'unknown'}），请确认已登录且歌曲可用` };
      }
      return { ok: true, url: String(info.url).replace(/^http:\/\//, 'https://') };
    } catch (error) {
      return { ok: false, url: '', reason: String(error) };
    }
  },

  importCookie(cookieString: string): Promise<MusicCookieStatus> {
    return importCookies(NETEASE_URL, 'music.163.com', cookieString).then(() => this.status());
  },
  clearSession(): Promise<MusicClearResult> {
    return clearCookies('music.163.com');
  },
};

let kugouMid = '';
function getKugouMid(): string {
  if (!kugouMid) {
    kugouMid = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  }
  return kugouMid;
}

const kugou: MusicPlatformAdapter = {
  id: 'kugou',
  name: '酷狗音乐',
  loginUrl: KUGOU_URL,
  referer: KUGOU_URL,

  async status(): Promise<MusicCookieStatus> {
    try {
      const cookies = await readCookies(KUGOU_URL, 'kugou.com');
      const loginTicket = findCookie(cookies, 't')?.value || '';
      const kugooId = findCookie(cookies, 'KugooID')?.value || '';
      const account = kugooId || findCookie(cookies, 'kg_mid')?.value || '';
      return {
        ok: true,
        count: cookies.length,
        names: cookies.map((cookie) => cookie.name),
        loggedIn: Boolean(loginTicket || kugooId),
        account: safeDecode(account),
      };
    } catch (error) {
      return { ok: false, count: 0, names: [], loggedIn: false, account: '', reason: String(error) };
    }
  },

  async search(keyword: string): Promise<MusicSearchResult> {
    try {
      const url =
        'https://songsearch.kugou.com/song_search_v2?keyword=' +
        encodeURIComponent(String(keyword || '').trim()) +
        '&page=1&pagesize=10&platform=WebFilter&filter=2&iscorrection=1&fuzzy_privacy=0&userid=0';
      const { status, text } = await httpGet(url, this.referer, { 'User-Agent': UA });
      if (status !== 200) return { ok: false, songs: [], reason: `HTTP ${status}` };
      const json = JSON.parse(text);
      if (json?.status !== 1) return { ok: false, songs: [], reason: `search status ${json?.status}` };
      const list: any[] = json?.data?.lists || [];
      const songs: MusicSong[] = list
        .filter((item) => item?.FileHash)
        .map((item) => ({
          id: String(item.FileHash),
          name: String(item.SongName || ''),
          singer: String(item.SingerName || ''),
          album: String(item.AlbumName || ''),
          duration: Number(item.Duration || 0),
          extra: { hash: String(item.FileHash), album_id: String(item.AlbumID || '') },
        }));
      return { ok: true, songs };
    } catch (error) {
      return { ok: false, songs: [], reason: String(error) };
    }
  },

  async playUrl(song: MusicSong): Promise<MusicPlayUrlResult> {
    try {
      const cookies = await readCookies(KUGOU_URL, 'kugou.com');
      const mid = findCookie(cookies, 'kg_mid')?.value || getKugouMid();
      const cookieHeader = cookies
        .filter((cookie) => cookie.name && cookie.value)
        .map((cookie) => `${cookie.name}=${cookie.value}`)
        .join('; ');
      const hash = song.extra?.hash || song.id;
      const albumId = song.extra?.album_id || '';
      const url =
        'https://wwwapi.kugou.com/yy/index.php?r=play/getdata&hash=' +
        encodeURIComponent(hash) +
        '&album_id=' +
        encodeURIComponent(albumId) +
        '&mid=' +
        encodeURIComponent(mid) +
        '&platid=4';
      const { status, text } = await httpGet(url, this.referer, {
        Cookie: `${cookieHeader}; kg_mid=${mid}`,
      });
      if (status !== 200) return { ok: false, url: '', reason: `HTTP ${status}` };
      const json = JSON.parse(text);
      if (json?.err_code) {
        return { ok: false, url: '', reason: `酷狗返回错误 ${json.err_code}（版权受限或需要登录）` };
      }
      const playUrl = String(json?.data?.play_url || json?.data?.url || '');
      if (!playUrl) return { ok: false, url: '', reason: '未获取到播放地址，请确认已登录酷狗' };
      return { ok: true, url: playUrl };
    } catch (error) {
      return { ok: false, url: '', reason: String(error) };
    }
  },

  importCookie(cookieString: string): Promise<MusicCookieStatus> {
    return importCookies(KUGOU_URL, 'kugou.com', cookieString).then(() => this.status());
  },
  clearSession(): Promise<MusicClearResult> {
    return clearCookies('kugou.com');
  },
};

export const musicPlatforms: Record<MusicPlatformId, MusicPlatformAdapter> = { qq, netease, kugou };

export const musicPlatformList: MusicPlatformAdapter[] = [qq, netease, kugou];

function getAdapter(platform: MusicPlatformId): MusicPlatformAdapter | null {
  return musicPlatforms[platform] || null;
}

let loginWindow: BrowserWindow | null = null;

/** 登录页发生跳转/关闭时通知渲染层立即刷新登录态 */
function notifyLoginChanged(platform: MusicPlatformId): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('music-login-changed', platform);
  }
}

function openLoginWindow(adapter: MusicPlatformAdapter): void {
  if (loginWindow && !loginWindow.isDestroyed()) {
    loginWindow.loadURL(adapter.loginUrl);
    loginWindow.focus();
    notifyLoginChanged(adapter.id);
    return;
  }
  loginWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      devTools: false,
    },
  });
  loginWindow.loadURL(adapter.loginUrl);
  loginWindow.webContents.on('did-navigate', () => notifyLoginChanged(adapter.id));
  loginWindow.webContents.on('did-finish-load', () => notifyLoginChanged(adapter.id));
  loginWindow.on('closed', () => {
    loginWindow = null;
    notifyLoginChanged(adapter.id);
  });
  notifyLoginChanged(adapter.id);
}

/** 注册三个平台共用的 IPC，在 app.whenReady 之后调用 */
export function installMusic(): void {
  // 渲染层直接播放音频时，按平台补上对应 Referer，避免 CDN 防盗链拦截
  session.defaultSession.webRequest.onBeforeSendHeaders(
    {
      urls: [
        'http://*.qq.com/*',
        'https://*.qq.com/*',
        'http://*.tc.qq.com/*',
        'https://*.tc.qq.com/*',
        'http://*.music.163.com/*',
        'https://*.music.163.com/*',
        'http://*.music.126.net/*',
        'https://*.music.126.net/*',
        'http://*.kugou.com/*',
        'https://*.kugou.com/*',
      ],
    },
    (details, callback) => {
      let referer = '';
      const host = new URL(details.url).hostname;
      if (/qq\.com$/.test(host)) referer = QQ_URL;
      else if (/music\.163\.com$|music\.126\.net$/.test(host)) referer = NETEASE_URL;
      else if (/kugou\.com$/.test(host)) referer = KUGOU_URL;
      if (!referer) {
        callback({ requestHeaders: details.requestHeaders });
        return;
      }
      const headers = { ...details.requestHeaders };
      headers['Referer'] = referer;
      callback({ requestHeaders: headers });
    }
  );

  ipcMain.on('open-music-login', (_event, platform: MusicPlatformId) => {
    const adapter = getAdapter(platform);
    if (adapter) openLoginWindow(adapter);
  });

  ipcMain.handle('music-cookie-status', async (_event, platform: MusicPlatformId) => {
    const adapter = getAdapter(platform);
    if (!adapter) return { ok: false, count: 0, names: [], loggedIn: false, account: '', reason: '未知平台' };
    return adapter.status();
  });

  ipcMain.handle('music-import-cookie', async (_event, platform: MusicPlatformId, cookieString: string) => {
    const adapter = getAdapter(platform);
    if (!adapter) return { ok: false, count: 0, names: [], loggedIn: false, account: '', reason: '未知平台' };
    return adapter.importCookie(cookieString);
  });

  ipcMain.handle('music-clear-session', async (_event, platform: MusicPlatformId) => {
    const adapter = getAdapter(platform);
    if (!adapter) return { ok: false, removed: 0, reason: '未知平台' };
    return adapter.clearSession();
  });

  ipcMain.handle('music-search', async (_event, platform: MusicPlatformId, keyword: string) => {
    console.log(`[music-search] 收到请求 platform=${platform} keyword=${keyword}`);
    const adapter = getAdapter(platform);
    if (!adapter) return { ok: false, songs: [], reason: '未知平台' };
    const result = await adapter.search(keyword);
    console.log(`[music-search] 结果 platform=${platform} ok=${result.ok} songs=${result.songs.length} reason=${result.reason || ''}`);
    return result;
  });

  ipcMain.handle('music-play-url', async (_event, platform: MusicPlatformId, song: MusicSong) => {
    console.log(`[music-play-url] 收到请求 platform=${platform} song=${song?.name || song?.id || ''}`);
    const adapter = getAdapter(platform);
    if (!adapter) return { ok: false, url: '', reason: '未知平台' };
    const result = await adapter.playUrl(song);
    console.log(`[music-play-url] 结果 platform=${platform} ok=${result.ok} reason=${result.reason || ''}`);
    return result;
  });
}
