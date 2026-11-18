import { defineStore } from 'pinia';
import type { MusicPlatformId, MusicPlaylist, MusicSong } from '../typings/electron';

export interface MusicQueueItem {
  key: string;
  platform: MusicPlatformId;
  song: MusicSong;
  requester: string;
  requestedAt: number;
  /** 来源：点歌队列优先于歌单播放 */
  source?: 'request' | 'playlist';
  /** 歌单内序号，仅 source=playlist 时有值 */
  playlistIndex?: number;
}

export interface PlatformCookieState {
  loggedIn: boolean;
  account: string;
}

export interface LyricLine {
  /** 该行出现的时间（秒） */
  time: number;
  text: string;
}

export const useMusicStore = defineStore('music', {
  state: () => ({
    /** 当前启用的音乐平台，三个平台同时只有一个生效 */
    platform: 'qq' as MusicPlatformId,
    /** 在线点歌总开关 */
    enabled: false,
    /** 弹幕指令前缀，默认「点歌」 */
    command: '点歌',
    /** 播放音量 0~1 */
    volume: 0.7,
    /** 队列最大长度 */
    maxQueue: 10,
    /** 同一首歌的重复点歌冷却（秒） */
    cooldown: 10,
    cookieStates: {
      qq: { loggedIn: false, account: '' },
      netease: { loggedIn: false, account: '' },
      kugou: { loggedIn: false, account: '' },
    } as Record<MusicPlatformId, PlatformCookieState>,
    cookieReasons: {
      qq: '',
      netease: '',
      kugou: '',
    } as Record<MusicPlatformId, string>,
    current: null as MusicQueueItem | null,
    queue: [] as MusicQueueItem[],
    lastError: '',
    /** 当前登录账号的歌单列表 */
    playlists: [] as MusicPlaylist[],
    playlistLoading: false,
    playlistError: '',
    /** 用户选中的歌单及其中的歌曲 */
    activePlaylistId: '',
    playlistSongs: [] as MusicSong[],
    /** 下一首歌单歌曲的下标 */
    playlistCursor: 0,
    /** 是否把歌单作为背景播放源（点歌队列为空时自动接上） */
    playlistActive: false,
    /** 歌单播完后是否从头循环 */
    loopPlaylist: true,
    /** 播放循环模式：单曲循环 / 列表循环（互斥） */
    repeatMode: 'list' as 'single' | 'list',
    /** 当前歌曲的实时歌词（LRC 解析后） */
    lyricLines: [] as LyricLine[],
    /** 当前高亮的歌词行下标 */
    lyricIndex: -1,
    lyricError: '',
    /** 是否处于暂停状态 */
    paused: false,
    /** 点歌独立窗口是否开启 */
    isOpenSongRequestWindow: false,
  }),
  persist: {
    pick: ['platform', 'enabled', 'command', 'volume', 'maxQueue', 'cooldown', 'loopPlaylist', 'repeatMode'],
  },
});
