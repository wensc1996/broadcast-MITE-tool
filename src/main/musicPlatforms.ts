import { createHash } from 'node:crypto';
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
  MusicLyricResult,
  MusicPlatformAdapter,
  MusicPlatformId,
  MusicPlayUrlResult,
  MusicPlaylistResult,
  MusicPlaylistSongsResult,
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

/** 从 QQ 歌单项里尽力提取歌曲数，兼容各版本接口返回的字段名 */
function pickPlaylistCount(item: any): number {
  if (!item || typeof item !== 'object') return 0;
  const keys = [
    'listnum',
    'songnum',
    'songcount',
    'song_count',
    'total_song_num',
    'total',
    'count',
    'num',
    'dissnum',
    'size',
  ];
  for (const key of keys) {
    const value = item[key];
    if (value === undefined || value === null || value === '') continue;
    const num = Number(value);
    if (Number.isFinite(num) && num >= 0) return num;
  }
  for (const [key, value] of Object.entries(item)) {
    if (!/(num|count|total|size)/i.test(key)) continue;
    const num = Number(value);
    if (Number.isFinite(num) && num > 0) return num;
  }
  // 个人主页接口的歌单项把数量写在 subtitle 里，例如「50 首    4次播放」
  const subtitle = String(item.subtitle || '');
  const match = subtitle.match(/(\d+)\s*首/);
  if (match) return Number(match[1]);
  return 0;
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

  async playlists(): Promise<MusicPlaylistResult> {
    try {
      const cookies = await readQqCookies();
      const uin = pickQqUin(cookies);
      if (!uin) return { ok: false, playlists: [], reason: '未识别到 QQ 登录态，请先登录' };
      const numericUin = Number.parseInt(uin, 10) || 0;
      const params = new URLSearchParams({
        _: String(Date.now()),
        cv: '4747474',
        ct: '24',
        format: 'json',
        inCharset: 'utf-8',
        outCharset: 'utf-8',
        notice: '0',
        platform: 'yqq.json',
        needNewCode: '0',
        uin: String(numericUin),
        g_tk_new_20200303: '0',
        g_tk: '0',
        cid: '205360838',
        userid: String(numericUin),
        reqfrom: '1',
        reqtype: '0',
        hostUin: '0',
        loginUin: String(numericUin),
      });
      const { status, text } = await httpGet(
        `https://c.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg?${params.toString()}`,
        `https://y.qq.com/portal/profile.html?uin=${numericUin}`
      );
      if (status !== 200) return { ok: false, playlists: [], reason: `HTTP ${status}` };
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        json = parseJsonp(text);
      }
      if (typeof json?.code === 'number' && json.code !== 0) {
        const message = String(json.msg || json.message || json.errmsg || '获取歌单失败');
        return { ok: false, playlists: [], reason: `QQ 返回 ${json.code}：${message}` };
      }
      const toPlaylist = (item: any, source: 'created' | 'collected' = 'created') => ({
        id: String(item?.dissid ?? item?.id ?? item?.tid ?? item?.dissId ?? ''),
        name: String(item?.dissname || item?.title || item?.name || '未命名歌单'),
        count: pickPlaylistCount(item),
        cover: String(item?.picurl || item?.logo || item?.imgkey || ''),
        source,
      });

      // 「我喜欢」：个人主页响应 data.mymusic 中的项（title 含「我喜欢」或 type===1）
      const mymusic: any[] = Array.isArray(json?.data?.mymusic) ? json.data.mymusic : [];
      const likedItems = mymusic.filter(
        (item) =>
          item &&
          (item.type === 1 || /我喜欢/i.test(String(item.title || item.dissname || item.name || '')))
      );

      // 通用：从接口结果里宽松提取歌单数组（兼容 fav CGI 的 disslist 等字段）
      const pickList = (result: any): any[] => {
        const data = result?.data ?? result ?? {};
        if (Array.isArray(data)) return data;
        const keys = [
          'cdlist', 'disslist', 'dissList', 'playlist', 'list', 'playlists', 'favList', 'vectorPlaylist',
          'itemList', 'playlistInfo', 'dirList', 'vecPlaylistInfo', 'vPlaylist',
          'favPlaylist', 'collectList', 'playlistVec', 'songlist',
        ];
        for (const key of keys) {
          const value = data[key];
          if (Array.isArray(value)) return value;
          if (value && typeof value === 'object') {
            for (const sub of ['list', 'playlist', 'items', 'dissList', 'vecPlaylist', 'vectorPlaylist', 'info', 'vecPlaylistInfo']) {
              if (Array.isArray(value[sub])) return value[sub];
            }
          }
        }
        return [];
      };

      // 个人主页：mydiss 下可能同时含自建与收藏歌单，收集所有数组字段而非只取第一个
      const collectArrays = (obj: any): any[][] => {
        const arrays: any[][] = [];
        if (!obj || typeof obj !== 'object') return arrays;
        for (const value of Object.values(obj)) {
          if (Array.isArray(value)) arrays.push(value);
        }
        return arrays;
      };
      const profileList: any[] = [];
      const mydiss = json?.data?.mydiss;
      if (mydiss) {
        // 优先取 list，其余 mydiss 子数组（收藏等）一并收集
        for (const arr of collectArrays(mydiss)) profileList.push(...arr);
      }
      // 兜底：其它常见顶层歌单字段
      for (const candidate of [
        json?.data?.createdDissList,
        json?.data?.createdList,
        json?.data?.creator?.playlist,
        json?.data?.creator?.playlists,
        json?.data?.collectList,
        json?.data?.collectDissList,
        json?.data?.playlist,
        json?.data?.playlists,
      ]) {
        if (Array.isArray(candidate)) profileList.push(...candidate);
      }
      console.log(`[music-playlists] 个人主页 mydiss 字段: ${mydiss ? Object.keys(mydiss).join(',') : '无'}，收集歌单=${profileList.length}`);

      // 收藏歌单：与 profile 同系的 fav CGI，GET + Cookie 即可，reqtype=3 表示收藏歌单
      const favLists: any[][] = [];
      try {
        const skey = pickQqSkey(cookies);
        const gtk = getGTK(skey);
        const favParams = new URLSearchParams({
          g_tk: String(gtk),
          loginUin: uin,
          hostUin: '0',
          format: 'json',
          inCharset: 'utf-8',
          outCharset: 'utf-8',
          notice: '0',
          platform: 'yqq.json',
          needNewCode: '0',
          ct: '20',
          cid: '205360956',
          userid: String(numericUin),
          reqtype: '3',
          sin: '0',
          ein: '500',
        });
        const favResult = await httpGet(
          `https://c.y.qq.com/fav/fcgi-bin/fcg_get_profile_order_asset.fcg?${favParams.toString()}`,
          `https://y.qq.com/portal/profile.html?uin=${numericUin}`
        );
        if (favResult.status === 200) {
          let favJson: any;
          try { favJson = JSON.parse(favResult.text); } catch { favJson = parseJsonp(favResult.text); }
          const favData = favJson?.data || {};
          console.log(`[music-playlists] 收藏歌单接口 code=${favJson?.code} subcode=${favJson?.subcode} msg=${favJson?.msg || ''} data字段=${Object.keys(favData).join(',')}`);
          const favList = pickList(favData);
          if (favList.length) {
            favLists.push(favList);
            console.log(`[music-playlists] 收藏歌单样本: ${JSON.stringify(favList[0]).slice(0, 500)}`);
          }
        } else {
          console.log(`[music-playlists] 收藏歌单接口 HTTP ${favResult.status}`);
        }
      } catch (error) {
        console.log(`[music-playlists] 收藏歌单接口异常: ${String(error)}`);
      }

      const seen = new Set<string>();
      const playlists: Array<{ id: string; name: string; count: number; cover: string; source: 'created' | 'collected' }> = [];
      const push = (item: any, source: 'created' | 'collected', forceName?: string) => {
        const playlist = toPlaylist(item, source);
        if (!playlist.id || playlist.id === '0' || seen.has(playlist.id)) return;
        if (forceName) playlist.name = forceName;
        seen.add(playlist.id);
        playlists.push(playlist);
      };
      // 「我喜欢」归入自建歌单，固定排在首位
      for (const item of likedItems) push(item, 'created', '我喜欢');
      // 个人主页自建（cdlist/fav 里可能含同名，按 dissid 去重）
      for (const item of profileList) push(item, 'created');
      // 收藏歌单接口
      for (const list of favLists) for (const item of list) push(item, 'collected');
      console.log(`[music-playlists] 合并后歌单总数=${playlists.length}（自建=${playlists.filter((p) => p.source === 'created').length} 收藏=${playlists.filter((p) => p.source === 'collected').length}）`);
      return { ok: true, playlists };
    } catch (error) {
      return { ok: false, playlists: [], reason: String(error) };
    }
  },

  async playlistSongs(id: string): Promise<MusicPlaylistSongsResult> {
    try {
      if (!id) return { ok: false, songs: [], reason: '缺少歌单 ID' };
      const toSongs = (list: any[]): MusicSong[] =>
        list
          .filter((item) => item?.mid || item?.songmid)
          .map((item) => ({
            id: String(item.mid || item.songmid),
            name: String(item.name || item.title || item.songname || ''),
            singer: Array.isArray(item.singer)
              ? item.singer.map((s: any) => s.name).join(' / ')
              : String(item.singer || item.singername || ''),
            album: String(item.album?.name || item.albumname || ''),
            duration: Number(item.interval || 0),
            extra: item.vid ? { vid: String(item.vid) } : undefined,
          }));

      const params = new URLSearchParams({
        disstid: id,
        format: 'json',
        outCharset: 'utf-8',
        type: '1',
        json: '1',
        utf8: '1',
        onlysong: '0',
        new_format: '1',
      });
      const { status, text } = await httpGet(
        `https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?${params.toString()}`,
        this.referer
      );
      if (status !== 200) return { ok: false, songs: [], reason: `HTTP ${status}` };
      const json = parseJsonp(text);
      if (typeof json?.code === 'number' && json.code !== 0 && !json?.cdlist?.length) {
        return {
          ok: false,
          songs: [],
          reason: `QQ 返回 ${json.code}：${String(json.msg || json.message || '获取歌单详情失败')}`,
        };
      }
      const songs = toSongs(json?.cdlist?.[0]?.songlist || []);
      if (songs.length) return { ok: true, songs };

      const fallbackUrl =
        'https://c.y.qq.com/v8/fcg-bin/fcg_v8_playlist_cp.fcg?format=json&newsong=1&platform=jqwx&tpl=mac&id=' +
        encodeURIComponent(id);
      const fallback = await httpGet(fallbackUrl, this.referer);
      if (fallback.status !== 200) return { ok: false, songs: [], reason: `HTTP ${fallback.status}` };
      const fallbackJson = parseJsonp(fallback.text);
      return { ok: true, songs: toSongs(fallbackJson?.data?.cdlist?.[0]?.songlist || []) };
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

  async lyric(song: MusicSong): Promise<MusicLyricResult> {
    try {
      if (!song?.id) return { ok: false, lyric: '', trans: '', reason: '缺少歌曲 ID' };
      const params = new URLSearchParams({
        songmid: song.id,
        format: 'json',
        nobase64: '1',
      });
      const { status, text } = await httpGet(
        `https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?${params.toString()}`,
        this.referer
      );
      if (status !== 200) return { ok: false, lyric: '', trans: '', reason: `HTTP ${status}` };
      const json = parseJsonp(text);
      if (json?.retcode && json.retcode !== 0) {
        return { ok: false, lyric: '', trans: '', reason: `lyric retcode ${json.retcode}` };
      }
      const decode = (value: unknown): string => {
        const raw = String(value || '');
        if (!raw) return '';
        // nobase64=1 时通常是明文；兼容个别仍返回 Base64 的情况
        if (!raw.includes('[') && /^[A-Za-z0-9+/=\s]+$/.test(raw)) {
          try {
            return Buffer.from(raw, 'base64').toString('utf-8');
          } catch (error) {
            return raw;
          }
        }
        return raw;
      };
      return { ok: true, lyric: decode(json?.lyric), trans: decode(json?.trans) };
    } catch (error) {
      return { ok: false, lyric: '', trans: '', reason: String(error) };
    }
  },

  importCookie(cookieString: string): Promise<MusicCookieStatus> {
    return importCookies(QQ_URL, 'qq.com', cookieString).then(() => this.status());
  },
  clearSession(): Promise<MusicClearResult> {
    return clearCookies('qq.com');
  },
};

/** 通过登录态获取当前网易云账号 uid / 昵称 */
async function getNeteaseAccount(): Promise<{ uid: string; nickname: string }> {
  try {
    const { status, text } = await httpGet(
      'https://music.163.com/api/nuser/account/get',
      NETEASE_URL
    );
    if (status !== 200) return { uid: '', nickname: '' };
    const json = JSON.parse(text);
    if (json?.code !== 200) return { uid: '', nickname: '' };
    return {
      uid: String(json.account?.id ?? json.profile?.userId ?? ''),
      nickname: String(json.profile?.nickname || ''),
    };
  } catch (error) {
    console.error('[netease-account] 获取账号失败', error);
    return { uid: '', nickname: '' };
  }
}

function toNeteaseSong(item: any): MusicSong {
  return {
    id: String(item?.id || ''),
    name: String(item?.name || ''),
    singer: Array.isArray(item?.ar)
      ? item.ar.map((a: any) => a.name).join(' / ')
      : Array.isArray(item?.artists)
        ? item.artists.map((a: any) => a.name).join(' / ')
        : '',
    album: String(item?.al?.name || item?.album?.name || ''),
    duration: Number(item?.dt || item?.duration || 0) / 1000,
  };
}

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

  async playlists(): Promise<MusicPlaylistResult> {
    try {
      const loginStatus = await this.status();
      if (!loginStatus.loggedIn) {
        return { ok: false, playlists: [], reason: '网易云音乐未登录，请先登录后再获取歌单' };
      }
      const account = await getNeteaseAccount();
      if (!account.uid) {
        return { ok: false, playlists: [], reason: '未获取到网易云平台账号 ID，请重新登录' };
      }
      const { status, text } = await httpGet(
        `https://music.163.com/api/user/playlist?uid=${encodeURIComponent(account.uid)}&limit=100&offset=0`,
        this.referer
      );
      if (status !== 200) return { ok: false, playlists: [], reason: `HTTP ${status}` };
      const json = JSON.parse(text);
      if (json?.code !== 200) {
        return { ok: false, playlists: [], reason: `网易云返回 code=${json?.code}` };
      }
      const list: any[] = Array.isArray(json?.playlist) ? json.playlist : [];
      const toPlaylist = (item: any, source: 'created' | 'collected') => ({
        id: String(item?.id ?? ''),
        name: String(item?.name || '未命名歌单'),
        count: Number(item?.trackCount || 0),
        cover: String(item?.coverImgUrl || '').replace(/^http:\/\//, 'https://'),
        source,
      });
      const uid = String(account.uid ?? '');
      const isCreated = (item: any) =>
        item?.creator?.userId != null && String(item.creator.userId) === uid;

      const seen = new Set<string>();
      const playlists: Array<{ id: string; name: string; count: number; cover: string; source: 'created' | 'collected' }> = [];
      const push = (item: any, source: 'created' | 'collected') => {
        const playlist = toPlaylist(item, source);
        if (!playlist.id || seen.has(playlist.id)) return;
        seen.add(playlist.id);
        playlists.push(playlist);
      };
      // 自建歌单：creator.userId == 当前账号（「我喜欢的音乐」也在其中）；其余为收藏歌单
      for (const item of list) {
        if (seen.has(String(item?.id ?? ''))) continue;
        push(item, isCreated(item) ? 'created' : 'collected');
      }
      console.log(`[music-playlists] 网易云歌单分类：自建=${playlists.filter((p) => p.source === 'created').length} 收藏=${playlists.filter((p) => p.source === 'collected').length}`);
      return { ok: true, playlists };
    } catch (error) {
      return { ok: false, playlists: [], reason: String(error) };
    }
  },

  async playlistSongs(id: string): Promise<MusicPlaylistSongsResult> {
    try {
      if (!id) return { ok: false, songs: [], reason: '缺少歌单 ID' };
      const { status, text } = await httpGet(
        `https://music.163.com/api/playlist/detail?id=${encodeURIComponent(id)}`,
        this.referer
      );
      if (status !== 200) return { ok: false, songs: [], reason: `HTTP ${status}` };
      const json = JSON.parse(text);
      if (json?.code !== 200) {
        return { ok: false, songs: [], reason: `网易云返回 code=${json?.code}` };
      }
      const tracks: any[] = Array.isArray(json?.result?.tracks) ? json.result.tracks : [];
      const songs = tracks.filter((item) => item?.id).map(toNeteaseSong);
      return { ok: true, songs };
    } catch (error) {
      return { ok: false, songs: [], reason: String(error) };
    }
  },
  async lyric(song: MusicSong): Promise<MusicLyricResult> {
    try {
      if (!song?.id) return { ok: false, lyric: '', trans: '', reason: '缺少歌曲 ID' };
      const url =
        'https://music.163.com/api/song/lyric?id=' +
        encodeURIComponent(song.id) +
        '&lv=1&kv=1&tv=-1';
      const { status, text } = await httpGet(url, this.referer);
      if (status !== 200) return { ok: false, lyric: '', trans: '', reason: `HTTP ${status}` };
      const json = JSON.parse(text);
      if (json?.code !== 200) {
        return { ok: false, lyric: '', trans: '', reason: `网易云返回 code=${json?.code}` };
      }
      return {
        ok: true,
        lyric: String(json?.lrc?.lyric || ''),
        trans: String(json?.tlyric?.lyric || ''),
      };
    } catch (error) {
      return { ok: false, lyric: '', trans: '', reason: String(error) };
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

function md5(text: string): string {
  return createHash('md5').update(text, 'utf-8').digest('hex');
}

const KUGOU_SEARCH_SECRET = 'NVPh5oo715z5DIWAeQlhMDsWXXQV4hwt';
const KUGOU_SONGINFO_SECRET = 'NVPh5oo715z5DIWAeQlhMDsWXXQV4hwt';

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
    const word = String(keyword || '').trim();
    const mapSigned = (list: any[]): MusicSong[] =>
      list
        .filter((item) => item?.FileHash || item?.hash)
        .map((item) => {
          const hash = String(item.FileHash || item.hash || '');
          const encodeId = String(item.EMixSongID || item.encode_album_audio_id || '');
          return {
            id: hash,
            name: String(item.songname || item.SongName || ''),
            singer: String(item.singername || item.SingerName || ''),
            album: String(item.albumname || item.AlbumName || ''),
            duration: Number(item.duration || item.Duration || 0),
            extra: {
              hash,
              album_id: String(item.album_id || item.AlbumID || ''),
              audio_id: String(item.album_audio_id || item.Audioid || item.Scid || ''),
              encode_album_audio_id: encodeId,
            },
          };
        });

    try {
      const cookies = await readCookies(KUGOU_URL, 'kugou.com');
      const mid = findCookie(cookies, 'kg_mid')?.value || getKugouMid();
      const dfid = findCookie(cookies, 'kg_dfid')?.value || '0R7g5f2OX6eY2EBfN92rrRN0';
      const token =
        findCookie(cookies, 'token')?.value || findCookie(cookies, 't')?.value || '';
      const userid =
        findCookie(cookies, 'userid')?.value ||
        findCookie(cookies, 'KugooID')?.value ||
        findCookie(cookies, 'kugoo_uid')?.value ||
        '0';
      const clienttime = String(Date.now());
      const signature = md5(
        KUGOU_SEARCH_SECRET +
          'appid=1014bitrate=0callback=callback123clienttime=' + clienttime +
          'clientver=1000dfid=' + dfid +
          'filter=10inputtype=0iscorrection=1isfuzzy=0keyword=' + word +
          'mid=' + mid +
          'page=1pagesize=30platform=WebFilterprivilege_filter=0srcappid=2919token=' + token +
          'userid=' + userid + 'uuid=' + mid + KUGOU_SEARCH_SECRET
      );
      const params = new URLSearchParams({
        callback: 'callback123',
        srcappid: '2919',
        clientver: '1000',
        clienttime,
        mid,
        uuid: mid,
        dfid,
        keyword: word,
        page: '1',
        pagesize: '30',
        bitrate: '0',
        isfuzzy: '0',
        inputtype: '0',
        platform: 'WebFilter',
        userid,
        iscorrection: '1',
        privilege_filter: '0',
        filter: '10',
        token,
        appid: '1014',
        signature,
      });
      const { status, text } = await httpGet(
        `https://complexsearch.kugou.com/v2/search/song?${params.toString()}`,
        this.referer
      );
      if (status === 200) {
        const json = parseJsonp(text);
        const songs = mapSigned(json?.data?.lists || []);
        if (songs.length) return { ok: true, songs };
      }
    } catch (error) {
      console.error('[kugou-search] 签名搜索失败，回退旧接口', error);
    }

    try {
      const url =
        'https://songsearch.kugou.com/song_search_v2?keyword=' +
        encodeURIComponent(word) +
        '&page=1&pagesize=10&platform=WebFilter&filter=2&iscorrection=1&fuzzy_privacy=0&userid=0';
      const { status, text } = await httpGet(url, this.referer, { 'User-Agent': UA });
      if (status !== 200) return { ok: false, songs: [], reason: `HTTP ${status}` };
      const json = JSON.parse(text);
      if (json?.status !== 1) return { ok: false, songs: [], reason: `search status ${json?.status}` };
      return { ok: true, songs: mapSigned(json?.data?.lists || []) };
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
      const audioId = song.extra?.audio_id || '';
      let encodeAudioId = song.extra?.encode_album_audio_id || '';
      const dfid = findCookie(cookies, 'kg_dfid')?.value || '34dlds4MjPyk0XgC5n0MobxL';
      const params = new URLSearchParams({
        r: 'play/getdata',
        hash,
        album_id: albumId,
        album_audio_id: audioId,
        encode_album_audio_id: encodeAudioId,
        dfid,
        appid: '1014',
        mid,
        platid: '4',
        _: String(Date.now()),
      });
      const query = Array.from(params.entries())
        .filter(([, value]) => value !== '')
        .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
        .join('&');
      const headers = { Cookie: `${cookieHeader}; kg_mid=${mid}; kg_dfid=${dfid}` };
      let playUrl = '';

      // 优先使用新版 songinfo 接口（会员歌曲走这里，需要 token/userid）
      const token =
        findCookie(cookies, 'token')?.value || findCookie(cookies, 't')?.value || '';
      const userid =
        findCookie(cookies, 'userid')?.value ||
        findCookie(cookies, 'KugooID')?.value ||
        findCookie(cookies, 'kugoo_uid')?.value ||
        '';

      // 歌单歌曲接口只返回数字 album_audio_id，不返回 EMixSongID（encode_album_audio_id）。
      // 缺少它就无法走会员所需的新版 songinfo 接口，只能回落到会报 20010 的旧 getdata。
      // 这里用 hash 回查搜索结果精确补齐同一首歌的 EMixSongID。
      if (!encodeAudioId && hash) {
        try {
          const searchKeyword = `${song.singer || ''} ${song.name || ''}`.trim();
          const searched = await kugou.search(searchKeyword);
          const matched = searched.songs.find(
            (item) => (item.extra?.hash || item.id || '').toUpperCase() === hash.toUpperCase()
          );
          encodeAudioId = matched?.extra?.encode_album_audio_id || '';
        } catch (error) {
          console.error('[kugou-playurl] 回查补齐 encodeId 失败', error);
        }
      }

      if (token && userid && encodeAudioId) {
        try {
          const clienttime = String(Date.now());
          const songSignature = md5(
            KUGOU_SONGINFO_SECRET +
              'appid=1014clienttime=' + clienttime +
              'clientver=20000dfid=' + dfid +
              'encode_album_audio_id=' + encodeAudioId +
              'mid=' + mid +
              'platid=4srcappid=2919token=' + token +
              'userid=' + userid + 'uuid=' + mid + KUGOU_SONGINFO_SECRET
          );
          const songParams = new URLSearchParams({
            srcappid: '2919',
            clientver: '20000',
            clienttime,
            mid,
            uuid: mid,
            dfid,
            appid: '1014',
            platid: '4',
            encode_album_audio_id: encodeAudioId,
            token,
            userid,
            signature: songSignature,
          });
          const songResponse = await httpGet(
            `https://wwwapi.kugou.com/play/songinfo?${songParams.toString()}`,
            this.referer,
            headers
          );
          if (songResponse.status === 200) {
            const songJson = JSON.parse(songResponse.text);
            playUrl = String(
              songJson?.data?.play_url ||
                songJson?.data?.play_backup_url ||
                songJson?.data?.url ||
                ''
            );
            if (!playUrl) {
              console.error(
                `[kugou-playurl] songinfo 未返回地址 err=${songJson?.err_code || songJson?.error_code || ''} status=${songJson?.status}`
              );
            }
          }
        } catch (error) {
          console.error('[kugou-playurl] songinfo 失败', error);
        }
      }

      // 兼容旧版 getdata 接口
      if (!playUrl) {
        const hosts = ['https://wwwapi.kugou.com/yy/index.php', 'https://www.kugou.com/yy/index.php'];
        let json: any = null;
        for (const host of hosts) {
          const { status, text } = await httpGet(`${host}?${query}`, this.referer, headers);
          if (status !== 200) continue;
          try {
            json = JSON.parse(text);
          } catch {
            continue;
          }
          if (json?.err_code) {
            continue;
          }
          if (json?.data?.play_url || json?.data?.url) break;
        }
        playUrl = String(json?.data?.play_url || json?.data?.url || '');
        if (!playUrl) {
          const errCode = json?.err_code || 'unknown';
          return {
            ok: false,
            url: '',
            reason: `酷狗返回错误 ${errCode}（请确认已登录会员账号且设备 Cookie 有效）`,
          };
        }
      }
      return { ok: true, url: playUrl };
    } catch (error) {
      return { ok: false, url: '', reason: String(error) };
    }
  },

  async playlists(): Promise<MusicPlaylistResult> {
    try {
      const url =
        'http://mobilecdnbj.kugou.com/api/v3/tag/specialList?plat=0&page=1&pagesize=30&ugc=1&sort=2';
      const { status, text } = await httpGet(url, this.referer);
      if (status !== 200) return { ok: false, playlists: [], reason: `HTTP ${status}` };
      const json = JSON.parse(text);
      if (json?.status !== 1) {
        return { ok: false, playlists: [], reason: `酷狗返回 status=${json?.status}` };
      }
      const list: any[] = Array.isArray(json?.data?.info) ? json.data.info : [];
      const base = list
        .filter((item) => item?.specialid)
        .map((item) => ({
          id: String(item.specialid),
          name: String(item.specialname || '未命名歌单'),
          cover: String(item.imgurl || '').replace('{size}', '240').replace(/^http:\/\//, 'https://'),
          songcount: Number(item.songcount || 0),
        }));
      // 列表接口不返回歌曲数（percount 恒为 0），逐条补拉详情接口取真实 songcount，失败回退 0。
      const playlists = await Promise.all(
        base.map(async (item) => {
          let count = item.songcount;
          if (!count) {
            try {
              const detail = await httpGet(
                `http://mobilecdnbj.kugou.com/api/v3/special/info?specialid=${encodeURIComponent(item.id)}`,
                this.referer,
                {},
                5000
              );
              if (detail.status === 200) {
                const detailJson = JSON.parse(detail.text);
                count = Number(detailJson?.data?.songcount || 0);
              }
            } catch {
              // 详情失败时保留 0，不影响歌单本身展示
            }
          }
          return { id: item.id, name: item.name, count, cover: item.cover };
        })
      );
      return { ok: true, playlists };
    } catch (error) {
      return { ok: false, playlists: [], reason: String(error) };
    }
  },

  async playlistSongs(id: string): Promise<MusicPlaylistSongsResult> {
    try {
      if (!id) return { ok: false, songs: [], reason: '缺少歌单 ID' };
      const url =
        'http://mobilecdnbj.kugou.com/api/v3/special/song?specialid=' +
        encodeURIComponent(id) +
        '&page=1&pagesize=100';
      const { status, text } = await httpGet(url, this.referer);
      if (status !== 200) return { ok: false, songs: [], reason: `HTTP ${status}` };
      const json = JSON.parse(text);
      if (json?.status !== 1) {
        return { ok: false, songs: [], reason: `酷狗返回 status=${json?.status}` };
      }
      const list: any[] = Array.isArray(json?.data?.info) ? json.data.info : [];
      const songs: MusicSong[] = list
        .filter((item) => item?.hash)
        .map((item) => {
          const filename = String(item.filename || '');
          const parts = filename.split(/\s+-\s+/);
          const name = parts.length > 1 ? parts.slice(1).join(' - ') : String(item.songname || filename);
          const singer = parts.length > 1 ? parts[0] : String(item.singername || '');
          const hash = String(item.hash || '');
          return {
            id: hash,
            name,
            singer,
            album: String(item.albumname || ''),
            duration: Number(item.duration || 0),
            extra: {
              hash,
              album_id: String(item.album_id || ''),
              audio_id: String(item.audio_id || item.album_audio_id || ''),
            },
          };
        });
      return { ok: true, songs };
    } catch (error) {
      return { ok: false, songs: [], reason: String(error) };
    }
  },
  async lyric(song: MusicSong): Promise<MusicLyricResult> {
    try {
      const hash = song.extra?.hash || song.id;
      if (!hash) return { ok: false, lyric: '', trans: '', reason: '缺少歌曲 Hash' };
      const audioId = song.extra?.audio_id || '';
      const searchUrl =
        'https://krcs.kugou.com/search?ver=1&man=yes&client=mobi&keyword=&duration=&hash=' +
        encodeURIComponent(hash) +
        '&album_audio_id=' +
        encodeURIComponent(audioId);
      const searchResponse = await httpGet(searchUrl, this.referer);
      if (searchResponse.status !== 200) {
        return { ok: false, lyric: '', trans: '', reason: `HTTP ${searchResponse.status}` };
      }
      const searchJson = JSON.parse(searchResponse.text);
      const candidates: any[] = Array.isArray(searchJson?.candidates) ? searchJson.candidates : [];
      const candidate =
        candidates.find((item) => {
          const name = String(item?.song || '').trim();
          return name && name === song.name;
        }) || candidates[0];
      if (!candidate?.id || !candidate?.accesskey) {
        return { ok: false, lyric: '', trans: '', reason: '未找到匹配歌词' };
      }
      const downloadUrl =
        'https://krcs.kugou.com/download?ver=1&client=mobi&fmt=lrc&id=' +
        encodeURIComponent(String(candidate.id)) +
        '&accesskey=' +
        encodeURIComponent(String(candidate.accesskey));
      const downloadResponse = await httpGet(downloadUrl, this.referer);
      if (downloadResponse.status !== 200) {
        return { ok: false, lyric: '', trans: '', reason: `HTTP ${downloadResponse.status}` };
      }
      const downloadJson = JSON.parse(downloadResponse.text);
      const content = String(downloadJson?.content || '');
      if (!content) return { ok: false, lyric: '', trans: '', reason: '歌词内容为空' };
      const lrc = Buffer.from(content, 'base64').toString('utf-8').replace(/^\uFEFF/, '');
      return { ok: true, lyric: lrc, trans: '' };
    } catch (error) {
      return { ok: false, lyric: '', trans: '', reason: String(error) };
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
let autoCloseTimer: ReturnType<typeof setInterval> | null = null;
let loginAdapter: MusicPlatformAdapter | null = null;
/** 本次打开登录窗口是否启用「登录成功后自动关闭」：仅未登录时打开才启用 */
let autoCloseArmed = false;

/** 登录成功后自动关闭登录窗口 */
const AUTO_CLOSE_LOGIN_WINDOW = true;

/** 登录页发生跳转/关闭时通知渲染层立即刷新登录态 */
function notifyLoginChanged(platform: MusicPlatformId): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('music-login-changed', platform);
  }
}

function stopAutoClose(): void {
  if (autoCloseTimer) {
    clearInterval(autoCloseTimer);
    autoCloseTimer = null;
  }
}

/**
 * 自动抓取登录态：登录成功后关闭登录窗口。
 * status() 只读本地 Cookie，开销很低，用轮询兜底覆盖页面静止时完成登录的情况。
 */
async function tryAutoCloseLogin(adapter: MusicPlatformAdapter): Promise<void> {
  if (!AUTO_CLOSE_LOGIN_WINDOW) return;
  // 仅在「打开时未登录」的会话里自动关闭；已登录打开时保持窗口不关
  if (!autoCloseArmed) return;
  if (!loginWindow || loginWindow.isDestroyed() || loginAdapter?.id !== adapter.id) return;
  try {
    const status = await adapter.status();
    if (!status.loggedIn) return;
    // 检测到登录成功：通知渲染层后再关闭窗口
    notifyLoginChanged(adapter.id);
    stopAutoClose();
    if (loginWindow && !loginWindow.isDestroyed()) loginWindow.close();
  } catch {
    // status 内部已兜底，这里仅防止异常打断轮询
  }
}

function startAutoClose(adapter: MusicPlatformAdapter, armed: boolean): void {
  stopAutoClose();
  loginAdapter = adapter;
  autoCloseArmed = armed;
  if (!armed) return;
  // 页面加载/跳转后稍作延迟再检测，给 Cookie 写入会话留出时间
  autoCloseTimer = setInterval(() => void tryAutoCloseLogin(adapter), 1000);
}

async function openLoginWindow(adapter: MusicPlatformAdapter): Promise<void> {
  // 打开时已登录 → 不武装自动关闭，窗口保持打开供用户浏览/操作
  let loggedInAtOpen = false;
  try {
    loggedInAtOpen = Boolean((await adapter.status()).loggedIn);
  } catch {
    loggedInAtOpen = false;
  }
  const armed = !loggedInAtOpen;

  if (loginWindow && !loginWindow.isDestroyed()) {
    loginWindow.loadURL(adapter.loginUrl);
    loginWindow.focus();
    startAutoClose(adapter, armed);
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
  loginWindow.webContents.on('did-navigate', () => {
    notifyLoginChanged(adapter.id);
    setTimeout(() => void tryAutoCloseLogin(adapter), 500);
  });
  loginWindow.webContents.on('did-finish-load', () => {
    notifyLoginChanged(adapter.id);
    setTimeout(() => void tryAutoCloseLogin(adapter), 500);
  });
  loginWindow.on('closed', () => {
    loginWindow = null;
    stopAutoClose();
    autoCloseArmed = false;
    loginAdapter = null;
    notifyLoginChanged(adapter.id);
  });
  startAutoClose(adapter, armed);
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
    if (adapter) void openLoginWindow(adapter);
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

  ipcMain.handle('music-playlists', async (_event, platform: MusicPlatformId) => {
    const adapter = getAdapter(platform);
    if (!adapter) return { ok: false, playlists: [], reason: '未知平台' };
    const result = await adapter.playlists();
    console.log(`[music-playlists] platform=${platform} ok=${result.ok} count=${result.playlists.length} reason=${result.reason || ''}`);
    return result;
  });

  ipcMain.handle('music-playlist-songs', async (_event, platform: MusicPlatformId, id: string) => {
    const adapter = getAdapter(platform);
    if (!adapter) return { ok: false, songs: [], reason: '未知平台' };
    const result = await adapter.playlistSongs(id);
    console.log(`[music-playlist-songs] platform=${platform} id=${id} ok=${result.ok} count=${result.songs.length} reason=${result.reason || ''}`);
    return result;
  });

  ipcMain.handle('music-search', async (_event, platform: MusicPlatformId, keyword: string) => {
    const adapter = getAdapter(platform);
    if (!adapter) return { ok: false, songs: [], reason: '未知平台' };
    const result = await adapter.search(keyword);
    console.log(`[music-search] 结果 platform=${platform} ok=${result.ok} songs=${result.songs.length} reason=${result.reason || ''}`);
    return result;
  });

  ipcMain.handle('music-play-url', async (_event, platform: MusicPlatformId, song: MusicSong) => {
    const adapter = getAdapter(platform);
    if (!adapter) return { ok: false, url: '', reason: '未知平台' };
    const result = await adapter.playUrl(song);
    console.log(`[music-play-url] 结果 platform=${platform} ok=${result.ok} reason=${result.reason || ''}`);
    return result;
  });

  ipcMain.handle('music-lyric', async (_event, platform: MusicPlatformId, song: MusicSong) => {
    const adapter = getAdapter(platform);
    if (!adapter) return { ok: false, lyric: '', trans: '', reason: '未知平台' };
    const result = await adapter.lyric(song);
    console.log(`[music-lyric] platform=${platform} song=${song?.name || song?.id || ''} ok=${result.ok} lyricLen=${result.lyric.length} reason=${result.reason || ''}`);
    return result;
  });
}
