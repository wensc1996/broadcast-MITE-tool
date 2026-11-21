import { IgnoreMouseEventsOptions } from "electron";

export interface DouyinCookieStatus {
  count: number;
  names: string[];
  loggedIn: boolean;
  reason?: string;
}

export interface DouyinRoomInfoResult {
  ok: boolean;
  roomId?: string;
  uniqueId?: string;
  roomTitle?: string;
  roomUserCount?: string;
  avatar?: string;
  reason?: string;
}

export interface DouyinImFetchResult {
  ok: boolean;
  status: number;
  base64: string;
  bytes: number;
  reason?: string;
}

export type MusicPlatformId = 'qq' | 'netease' | 'kugou';

export interface MusicSong {
  id: string;
  name: string;
  singer: string;
  album: string;
  duration: number;
  extra?: Record<string, string>;
}

export interface MusicCookieStatus {
  ok: boolean;
  count: number;
  names: string[];
  loggedIn: boolean;
  account: string;
  reason?: string;
  hasUin?: boolean;
  hasSkey?: boolean;
  cookieDomains?: string[];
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
  lyric: string;
  trans: string;
  reason?: string;
}

/**
 * Should match main/preload.ts for typescript support in renderer
 */
export default interface ElectronApi {
  windowAction(action: string, pathName: string): void;
  reload: () => void;
  sendMessage: (message: string) => void
  alwaysTop: (flag: boolean, pathName: string) => void;
  setOpcity: (opacity: number) => void;
  setIgnoreMouseEvent: (ignore: boolean, options: IgnoreMouseEventsOptions, path: string) => void;
  setSize: (size: number[]) => void;
  openChildWindow: (path: string, width?: number, height?: number) => void;
  sizeStore: () => void;
  openDevTool: (routePath: string) => void;
  openDouyinWindow: (url: string) => void;
  closeDouyinWindow: () => void;

  probeLog: (message: string | string[]) => void;
  douyinCookieStatus: () => Promise<DouyinCookieStatus>;
  openDouyinLogin: () => void;
  onTappedFrame: (cb: (base64Frame: string) => void) => void;
  onDouyinWsUrl: (cb: (url: string) => void) => void;
  douyinImFetch: (url: string) => Promise<DouyinImFetchResult>;
  douyinRoomInfo: (roomNum: string) => Promise<DouyinRoomInfoResult>;
  clearDouyinSession: () => Promise<{
    ok: boolean;
    removed: number;
    remaining: number;
    reason?: string;
  }>;
  openMusicLogin: (platform: MusicPlatformId) => void;
  musicCookieStatus: (platform: MusicPlatformId) => Promise<MusicCookieStatus>;
  musicImportCookie: (platform: MusicPlatformId, cookie: string) => Promise<MusicCookieStatus>;
  musicClearSession: (platform: MusicPlatformId) => Promise<{ ok: boolean; removed: number; reason?: string }>;
  musicPlaylists: (platform: MusicPlatformId) => Promise<MusicPlaylistResult>;
  musicPlaylistSongs: (platform: MusicPlatformId, id: string) => Promise<MusicPlaylistSongsResult>;
  musicSearch: (platform: MusicPlatformId, keyword: string) => Promise<MusicSearchResult>;
  musicPlayUrl: (platform: MusicPlatformId, song: MusicSong) => Promise<MusicPlayUrlResult>;
  musicLyric: (platform: MusicPlatformId, song: MusicSong) => Promise<MusicLyricResult>;
  onMusicLoginChanged: (cb: (platform: MusicPlatformId) => void) => void;

  // 弹幕 TTS：返回 mp3 字节数组，失败返回 null；style 控制音色/语速/音调/音量
  ttsSpeak: (
    text: string,
    style?: { voice?: string; rate?: string; pitch?: string; volume?: string }
  ) => Promise<number[] | null>;

  onChildWindowClosed: (cb: (pathName: string) => void) => void;
  onChildWindowResized: (
    cb: (data: { pathName: string; width: number; height: number }) => void
  ) => void;
}

declare global {
  interface Window {
    electronAPI: ElectronApi,
  }
}
