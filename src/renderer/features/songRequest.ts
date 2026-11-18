import type { Pinia } from 'pinia';
import type { LiveFeature } from '../services/liveBus';
import type { MusicCookieStatus, MusicPlatformId, MusicSong } from '../typings/electron';
import { useMusicStore } from '../store/music';
import type { MusicQueueItem } from '../store/music';

/** 在线点歌：识别「点歌 歌名」弹幕，用当前选中的音乐平台搜索并依次播放。 */

let audio: HTMLAudioElement | null = null;
let loopRunning = false;
let finishWaiter: (() => void) | null = null;
let generation = 0;
const lastRequestAt = new Map<string, number>();

/** 同时输出到渲染控制台和主进程终端，便于排查整条链路 */
function debug(label: string, data?: unknown): void {
  let message = `[music] ${label}`;
  if (data !== undefined) {
    try {
      message += ` ${JSON.stringify(data)}`;
    } catch (error) {
      message += ` ${String(data)}`;
    }
  }
  console.log(message);
  try {
    window.electronAPI.probeLog?.(message);
  } catch (error) {
    // ignore
  }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 从弹幕内容中解析歌名，支持「点歌 安河桥」「点歌：安河桥」 */
export function parseSongKeyword(text: string, command: string): string {
  const prefix = (command || '点歌').trim() || '点歌';
  const match = String(text || '').match(new RegExp(`^\\s*${escapeRegExp(prefix)}\\s*[:：]?\\s*(\\S.*?)\\s*$`));
  return match ? match[1].trim() : '';
}

function normalize(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[\s（）()【】\[\]'’"“”·\-_]/g, '');
}

function pickBestSong(songs: MusicSong[], keyword: string): MusicSong | null {
  if (!songs.length) return null;
  const target = normalize(keyword);
  let best = songs[0];
  let bestScore = Number.MAX_SAFE_INTEGER;
  for (const song of songs) {
    const name = normalize(song.name);
    const score = name === target ? 0 : name.startsWith(target) ? 1 : name.includes(target) ? 2 : 3;
    if (score < bestScore) {
      bestScore = score;
      best = song;
    }
  }
  return best;
}

function getAudio(): HTMLAudioElement {
  if (!audio) {
    audio = new Audio();
    audio.preload = 'none';
  }
  return audio;
}

/** 等待当前歌曲自然结束、出错，或被手动跳过 */
function waitForFinish(player: HTMLAudioElement): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const complete = () => {
      if (done) return;
      done = true;
      player.removeEventListener('ended', complete);
      player.removeEventListener('error', complete);
      if (finishWaiter === complete) finishWaiter = null;
      resolve();
    };
    player.addEventListener('ended', complete);
    player.addEventListener('error', complete);
    finishWaiter = complete;
  });
}

/** 串行播放队列：一首结束/失败后自动播放下一首 */
async function playbackLoop(): Promise<void> {
  debug('playbackLoop 调用', { loopRunning, queueLength: useMusicStore().queue.length });
  if (loopRunning) return;
  loopRunning = true;
  try {
    while (true) {
      const store = useMusicStore();
      const item = store.queue.shift();
      if (!item) {
        debug('playbackLoop 队列空，结束');
        store.current = null;
        break;
      }
      const currentGeneration = generation;
      store.current = item;
      store.lastError = '';
      try {
        debug('请求播放地址', { platform: item.platform, song: item.song });
        const plainSong = JSON.parse(JSON.stringify(item.song)) as MusicSong;
        const result = await window.electronAPI.musicPlayUrl(item.platform, plainSong);
        debug('播放地址返回', result);
        if (currentGeneration !== generation) continue;
        if (!result.ok || !result.url) throw new Error(result.reason || '获取播放地址失败');
        const player = getAudio();
        player.src = result.url;
        player.volume = Math.min(1, Math.max(0, store.volume));
        const finished = waitForFinish(player);
        try {
          await player.play();
        } catch (error) {
          store.lastError = `播放失败：${String(error)}`;
          finishWaiter?.();
        }
        await finished;
      } catch (error) {
        const message = String(error instanceof Error ? error.message : error);
        debug('播放链路异常', message);
        store.lastError = message;
      }
    }
  } finally {
    loopRunning = false;
  }
}

/** 点歌入口：弹幕与手动测试共用，始终使用当前选中的平台 */
export async function requestSong(
  commandText: string,
  requester = '观众',
  options: { ignoreEnabled?: boolean } = {}
): Promise<{ ok: boolean; message: string }> {
  const store = useMusicStore();
  if (!store.enabled && !options.ignoreEnabled) return { ok: false, message: '在线点歌未开启' };
  const keyword = parseSongKeyword(commandText, store.command);
  if (!keyword) return { ok: false, message: '未识别到歌名，格式：点歌 歌名' };

  const now = Date.now();
  const cacheKey = `${store.platform}:${keyword}`;
  const last = lastRequestAt.get(cacheKey) || 0;
  if (now - last < Math.max(0, store.cooldown) * 1000) {
    return { ok: false, message: '这首歌刚点过，请稍后再点' };
  }
  if (lastRequestAt.size > 200) lastRequestAt.clear();
  lastRequestAt.set(cacheKey, now);

  let result;
  try {
    debug('发起搜索', { platform: store.platform, keyword });
    result = await window.electronAPI.musicSearch(store.platform, keyword);
    debug('搜索返回', result);
  } catch (error) {
    store.lastError = String(error);
    return { ok: false, message: `搜索失败：${String(error)}` };
  }
  if (!result.ok) {
    store.lastError = result.reason || '搜索失败';
    return { ok: false, message: result.reason || '搜索失败' };
  }
  const song = pickBestSong(result.songs, keyword);
  debug('选中的歌曲', song);
  if (!song) return { ok: false, message: `未找到歌曲：${keyword}` };

  const item: MusicQueueItem = {
    key: `${store.platform}:${song.id}:${now}`,
    platform: store.platform,
    song,
    requester,
    requestedAt: now,
  };
  if (store.queue.length >= Math.max(1, store.maxQueue)) store.queue.shift();
  store.queue.push(item);
  void playbackLoop();
  return { ok: true, message: `已点：${song.name} - ${song.singer}` };
}

/** 跳过当前歌曲 */
export function skipSong(): void {
  generation++;
  if (audio) {
    audio.pause();
    audio.currentTime = 0;
  }
  finishWaiter?.();
}

/** 停止播放并清空队列（切换平台时也会调用，保证同时只有一个平台在播放） */
export function stopSong(): void {
  useMusicStore().queue.length = 0;
  skipSong();
}

/** 手动指定队列中的歌曲立即播放 */
export function playSongNow(item: MusicQueueItem): void {
  const store = useMusicStore();
  const index = store.queue.findIndex((song) => song.key === item.key);
  if (index >= 0) store.queue.splice(index, 1);
  store.queue.unshift(item);
  skipSong();
  void playbackLoop();
}

export function setVolume(volume: number): void {
  const store = useMusicStore();
  store.volume = Math.min(1, Math.max(0, volume));
  if (audio) audio.volume = store.volume;
}

/** 刷新指定平台的登录态，不传则刷新当前平台 */
export async function refreshMusicCookieStatus(
  platform?: MusicPlatformId
): Promise<MusicCookieStatus | null> {
  const store = useMusicStore();
  const target = platform || store.platform;
  try {
    const status = await window.electronAPI.musicCookieStatus(target);
    store.cookieStates[target] = {
      loggedIn: Boolean(status.loggedIn),
      account: status.account || '',
    };
    store.cookieReasons[target] = status.loggedIn ? '' : status.reason || '未识别到登录 Cookie';
    return status;
  } catch (error) {
    store.lastError = `读取 ${target} 登录态失败：${String(error)}`;
    return null;
  }
}

/** 切换平台：停止并清空当前播放，确保同一时间只有一个平台运行 */
export function switchMusicPlatform(platform: MusicPlatformId): void {
  const store = useMusicStore();
  if (store.platform === platform) return;
  stopSong();
  store.platform = platform;
  store.lastError = '';
  void refreshMusicCookieStatus(platform);
}

const feature: LiveFeature = {
  name: 'songRequest',
  priority: 90,
  handle(_msg, ctx) {
    if (ctx.type !== 'chat') return;
    const store = useMusicStore();
    if (!store.enabled) return;
    if (!parseSongKeyword(ctx.content, store.command)) return;
    void requestSong(ctx.content, ctx.nickname || '观众');
  },
  install(pinia: Pinia) {
    const store = useMusicStore(pinia);
    let wasEnabled = store.enabled;
    let wasPlatform = store.platform;
    const unsubscribe = store.$subscribe((_mutation, state) => {
      if ((wasEnabled && !state.enabled) || wasPlatform !== state.platform) stopSong();
      wasEnabled = state.enabled;
      wasPlatform = state.platform;
    });
    void refreshMusicCookieStatus();
    return unsubscribe;
  },
};

export default feature;
