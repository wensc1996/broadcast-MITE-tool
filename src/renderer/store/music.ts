import { defineStore } from 'pinia';
import type { MusicPlatformId, MusicSong } from '../typings/electron';

export interface MusicQueueItem {
  key: string;
  platform: MusicPlatformId;
  song: MusicSong;
  requester: string;
  requestedAt: number;
}

export interface PlatformCookieState {
  loggedIn: boolean;
  account: string;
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
  }),
  persist: {
    pick: ['platform', 'enabled', 'command', 'volume', 'maxQueue', 'cooldown'],
  },
});
