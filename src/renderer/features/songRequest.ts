import type { Pinia } from 'pinia';
import type { LiveFeature } from '../services/liveBus';
import type { MusicCookieStatus, MusicPlatformId, MusicPlaylist, MusicSong } from '../typings/electron';
import { useMusicStore } from '../store/music';
import type { MusicQueueItem, LyricLine } from '../store/music';

/** 在线点歌：识别「点歌 歌名」弹幕，用当前选中的音乐平台搜索并依次播放。 */

let audio: HTMLAudioElement | null = null;
let loopRunning = false;
let finishWaiter: (() => void) | null = null;
let generation = 0;
/** 单曲循环时锁定的当前曲目；手动跳过/切换模式时清空 */
let repeatItem: MusicQueueItem | null = null;
const lastRequestAt = new Map<string, number>();

/** 关键节点日志：同时输出到渲染控制台和主进程终端 */
function debug(message: string): void {
  console.log(`[music] ${message}`);
  try {
    window.electronAPI.probeLog?.(message);
  } catch (error) {
    // ignore
  }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 从弹幕内容中解析歌名，严格遵循「点歌 歌名」格式。
 * 「点歌」后必须有空格（可多个）或冒号分隔，避免「点歌太好听了」这类普通弹幕被误判为点歌。
 * 支持：点歌 安河桥 / 点歌：安河桥 / 点歌: 安河桥
 */
export function parseSongKeyword(text: string, command: string): string {
  const prefix = (command || '点歌').trim() || '点歌';
  // [\s:：]+ 要求至少一个空白或冒号作为分隔；后面再吃掉紧邻的空白
  const match = String(text || '').match(
    new RegExp(`^\\s*${escapeRegExp(prefix)}[\\s:：]+(.*?)\\s*$`)
  );
  const keyword = match ? match[1].trim() : '';
  return keyword;
}

/** 默认选择与网页搜索一致的第一条结果 */
function pickBestSong(songs: MusicSong[], _keyword: string): MusicSong | null {
  return songs[0] || null;
}

let lyricListenerBound = false;

function getAudio(): HTMLAudioElement {
  if (!audio) {
    audio = new Audio();
    audio.preload = 'none';
  }
  if (!lyricListenerBound) {
    lyricListenerBound = true;
    // 播放进度变化时更新当前高亮歌词行
    audio.addEventListener('timeupdate', () => updateLyricIndex(audio!.currentTime));
    audio.addEventListener('seeked', () => updateLyricIndex(audio!.currentTime));
  }
  return audio;
}

/** 解析 [mm:ss.xx]歌词 行，过滤 [ti:] [ar:] 等元信息，按时间升序 */
export function parseLrc(lrc: string): LyricLine[] {
  if (!lrc) return [];
  const lines: LyricLine[] = [];
  const tag = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  for (const raw of String(lrc).split(/\r?\n/)) {
    const matches = Array.from(raw.matchAll(tag));
    if (!matches.length) continue;
    const text = raw.replace(tag, '').trim();
    if (!text) continue;
    for (const match of matches) {
      const minute = Number(match[1]);
      const second = Number(match[2]);
      const fraction = Number(String(match[3] || '0').padEnd(3, '0')) / 1000;
      lines.push({ time: minute * 60 + second + fraction, text });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}

/** 根据播放秒数定位当前歌词行（二分查找最后一个 time <= current） */
function updateLyricIndex(currentTime: number): void {
  const store = useMusicStore();
  const lines = store.lyricLines;
  if (!lines.length) {
    if (store.lyricIndex !== -1) store.lyricIndex = -1;
    return;
  }
  let low = 0;
  let high = lines.length - 1;
  let index = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= currentTime) {
      index = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  if (index !== store.lyricIndex) store.lyricIndex = index;
}

const lyricCache = new Map<string, LyricLine[]>();

/** 请求并装载当前歌曲歌词， generation 变化时丢弃过期结果 */
async function loadLyric(platform: MusicPlatformId, song: MusicSong, currentGeneration: number): Promise<void> {
  const store = useMusicStore();
  store.lyricLines = [];
  store.lyricIndex = -1;
  store.lyricError = '';
  const cacheKey = `${platform}:${song.id}`;
  const cached = lyricCache.get(cacheKey);
  if (cached) {
    store.lyricLines = cached;
    return;
  }
  try {
    const plainSong = JSON.parse(JSON.stringify(song)) as MusicSong;
    const result = await window.electronAPI.musicLyric(platform, plainSong);
    if (currentGeneration !== generation) return;
    if (!result.ok) {
      store.lyricError = result.reason || '歌词获取失败';
      return;
    }
    const lines = parseLrc(result.lyric);
    if (!lines.length) {
      store.lyricError = '这首歌曲暂无歌词';
      return;
    }
    lyricCache.set(cacheKey, lines);
    if (currentGeneration !== generation) return;
    store.lyricLines = lines;
    updateLyricIndex(audio ? audio.currentTime : 0);
  } catch (error) {
    if (currentGeneration !== generation) return;
    store.lyricError = `歌词获取失败：${String(error)}`;
  }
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

/** 取下一首：点歌队列严格优先，队列为空时按顺序从当前歌单取歌 */
function takeNextItem(store: ReturnType<typeof useMusicStore>): MusicQueueItem | null {
  const requested = store.queue.shift();
  if (requested) return { ...requested, source: 'request' };

  if (!store.playlistActive || !store.playlistSongs.length) return null;
  if (!store.loopPlaylist && store.playlistCursor >= store.playlistSongs.length) {
    store.playlistActive = false;
    return null;
  }
  const index = store.loopPlaylist
    ? store.playlistCursor % store.playlistSongs.length
    : store.playlistCursor;
  const song = store.playlistSongs[index];
  store.playlistCursor = index + 1;
  return {
    key: `playlist:${store.activePlaylistId}:${index}:${Date.now()}`,
    platform: store.platform,
    song,
    requester: '歌单',
    requestedAt: Date.now(),
    source: 'playlist',
    playlistIndex: index,
  };
}

/** 串行播放队列：点歌优先，队列空时接歌单；一首结束/失败后自动播放下一首 */
async function playbackLoop(): Promise<void> {
  if (loopRunning) return;
  loopRunning = true;
  try {
    while (true) {
      const store = useMusicStore();
      // 单曲循环：重复当前锁定的曲目，不再从队列/歌单取歌
      let item: MusicQueueItem | null;
      if (store.repeatMode === 'single' && repeatItem) {
        item = repeatItem;
      } else {
        item = takeNextItem(store);
        repeatItem = store.repeatMode === 'single' ? item : null;
      }
      if (!item) {
        store.current = null;
        repeatItem = null;
        store.lyricLines = [];
        store.lyricIndex = -1;
        break;
      }
      const currentGeneration = generation;
      store.current = item;
      store.lastError = '';
      store.paused = false;
      try {
        const plainSong = JSON.parse(JSON.stringify(item.song)) as MusicSong;
        const result = await window.electronAPI.musicPlayUrl(item.platform, plainSong);
        if (currentGeneration !== generation) continue;
        if (!result.ok || !result.url) throw new Error(result.reason || '获取播放地址失败');
        debug(`开始播放：${item.song.name} - ${item.song.singer}（${item.platform}）`);
        void loadLyric(item.platform, item.song, currentGeneration);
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
      // 播放出错时避免单曲循环疯狂重试同一首
      if (store.lastError && store.repeatMode === 'single') {
        repeatItem = null;
        store.repeatMode = 'list';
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
    result = await window.electronAPI.musicSearch(store.platform, keyword);
  } catch (error) {
    store.lastError = String(error);
    return { ok: false, message: `搜索失败：${String(error)}` };
  }
  if (!result.ok) {
    store.lastError = result.reason || '搜索失败';
    return { ok: false, message: result.reason || '搜索失败' };
  }
  const song = pickBestSong(result.songs, keyword);
  if (!song) return { ok: false, message: `未找到歌曲：${keyword}` };

  const item: MusicQueueItem = {
    key: `${store.platform}:${song.id}:${now}`,
    platform: store.platform,
    song,
    requester,
    requestedAt: now,
    source: 'request',
  };
  if (store.queue.length >= Math.max(1, store.maxQueue)) store.queue.shift();
  store.queue.push(item);
  void playbackLoop();
  return { ok: true, message: `已点：${song.name} - ${song.singer}` };
}

/** 当前平台搜索结果：带上平台标识，供手动点歌下拉展示 */
export interface PlatformSearchItem {
  key: string;
  platform: MusicPlatformId;
  song: MusicSong;
}

/** 在当前选中平台搜索歌曲，结果带上平台标识供下拉展示 */
export async function searchCurrentPlatformSongs(keyword: string): Promise<PlatformSearchItem[]> {
  const text = keyword.trim();
  if (!text) return [];
  const store = useMusicStore();
  const platform = store.platform;
  try {
    const result = await window.electronAPI.musicSearch(platform, text);
    if (!result.ok) return [];
    return result.songs.map((song, index) => ({
      key: `${platform}:${song.id}:${index}`,
      platform,
      song,
    }));
  } catch {
    return [];
  }
}

const PLATFORM_NAMES: Record<MusicPlatformId, string> = {
  qq: 'QQ 音乐',
  netease: '网易云音乐',
  kugou: '酷狗音乐',
};

/** 按搜索结果里选定的平台和歌曲直接入队，避免再次搜索取错同名歌曲 */
export async function requestSelectedSong(
  platform: MusicPlatformId,
  song: MusicSong,
  requester = '手动'
): Promise<{ ok: boolean; message: string }> {
  const store = useMusicStore();
  const now = Date.now();
  const cacheKey = `selected:${platform}:${song.id}`;
  const last = lastRequestAt.get(cacheKey) || 0;
  if (now - last < Math.max(0, store.cooldown) * 1000) {
    return { ok: false, message: '这首歌刚点过，请稍后再点' };
  }
  lastRequestAt.set(cacheKey, now);

  const item: MusicQueueItem = {
    key: `${platform}:${song.id}:${now}`,
    platform,
    song,
    requester,
    requestedAt: now,
    source: 'request',
  };
  if (store.queue.length >= Math.max(1, store.maxQueue)) store.queue.shift();
  store.queue.push(item);
  void playbackLoop();
  return { ok: true, message: `已点：${song.name} - ${song.singer}（${PLATFORM_NAMES[platform]}）` };
}

/** 暂停 / 继续播放（暂停不会触发跳过，恢复后从当前进度继续） */
export async function togglePause(): Promise<void> {
  const store = useMusicStore();
  if (!audio) return;
  if (store.paused) {
    try {
      await audio.play();
      store.paused = false;
    } catch (error) {
      store.lastError = `恢复播放失败：${String(error)}`;
    }
  } else {
    audio.pause();
    store.paused = true;
  }
}

/** 跳过当前歌曲（单曲循环时解除锁定，下一首将成为新的循环曲目） */
export function skipSong(): void {
  generation++;
  repeatItem = null;
  useMusicStore().paused = false;
  if (audio) {
    audio.pause();
    audio.currentTime = 0;
  }
  finishWaiter?.();
}

/** 停止播放并清空队列（切换平台时也会调用，保证同时只有一个平台在播放） */
export function stopSong(): void {
  const store = useMusicStore();
  store.queue.length = 0;
  store.playlistActive = false;
  store.playlistCursor = 0;
  store.lyricLines = [];
  store.lyricIndex = -1;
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

/** 从点歌队列移除指定歌曲，不影响正在播放的曲目 */
export function removeQueuedSong(key: string): void {
  const store = useMusicStore();
  const index = store.queue.findIndex((song) => song.key === key);
  if (index >= 0) store.queue.splice(index, 1);
}

/** 拉取当前登录账号的歌单列表（目前仅 QQ 音乐支持） */
export async function loadPlaylists(): Promise<boolean> {
  const store = useMusicStore();
  if (store.platform !== 'qq' && store.platform !== 'netease' && store.platform !== 'kugou') {
    store.playlistError = '歌单播放仅支持 QQ 音乐、网易云音乐和酷狗音乐';
    return false;
  }
  store.playlistLoading = true;
  store.playlistError = '';
  try {
    const result = await window.electronAPI.musicPlaylists(store.platform);
    if (!result.ok) throw new Error(result.reason || '获取歌单失败');
    store.playlists = result.playlists;
    return true;
  } catch (error) {
    store.playlistError = String(error instanceof Error ? error.message : error);
    return false;
  } finally {
    store.playlistLoading = false;
  }
}

/** 仅查询歌单歌曲用于浏览展示，不修改任何播放状态 */
export async function queryPlaylistSongs(id: string): Promise<MusicSong[] | null> {
  const store = useMusicStore();
  store.playlistError = '';
  store.playlistLoading = true;
  try {
    const result = await window.electronAPI.musicPlaylistSongs(store.platform, id);
    if (!result.ok) throw new Error(result.reason || '获取歌单歌曲失败');
    return result.songs;
  } catch (error) {
    store.playlistError = String(error instanceof Error ? error.message : error);
    return null;
  } finally {
    store.playlistLoading = false;
  }
}

/** 切换当前播放歌单并载入歌曲，不自动开始播放 */
export async function selectPlaylist(id: string): Promise<boolean> {
  const store = useMusicStore();
  const songs = await queryPlaylistSongs(id);
  if (!songs) return false;
  if (!songs.length) {
    store.playlistError = '该歌单没有可播放的歌曲';
    return false;
  }
  store.activePlaylistId = id;
  store.playlistSongs = songs;
  store.playlistCursor = 0;
  return true;
}

/** 播放整个歌单：歌单作为背景播放源，点歌队列插入时会优先播放 */
export async function playPlaylist(playlist: MusicPlaylist): Promise<boolean> {
  if (!(await selectPlaylist(playlist.id))) return false;
  const store = useMusicStore();
  store.playlistCursor = 0;
  store.playlistActive = true;
  skipSong();
  void playbackLoop();
  return true;
}

/**
 * 从歌单指定位置开始播放。
 * 传入 playlist 时先切换当前播放歌单（用于浏览页里点某首歌直接播放），否则沿用当前播放歌单。
 */
export function playPlaylistSong(
  index: number,
  playlist?: { id: string; songs: MusicSong[] }
): void {
  const store = useMusicStore();
  if (playlist) {
    if (!playlist.songs.length) return;
    store.activePlaylistId = playlist.id;
    store.playlistSongs = playlist.songs;
  }
  if (!store.playlistSongs.length) return;
  store.playlistCursor = Math.max(0, Math.min(index, store.playlistSongs.length - 1));
  store.playlistActive = true;
  skipSong();
  void playbackLoop();
}

export function setLoopPlaylist(value: boolean): void {
  useMusicStore().loopPlaylist = value;
}

/** 切换循环模式：切回列表循环时解除单曲锁定，让播放按队列/歌单继续 */
export function setRepeatMode(mode: 'single' | 'list'): void {
  const store = useMusicStore();
  if (store.repeatMode === mode) return;
  store.repeatMode = mode;
  if (mode === 'list') {
    repeatItem = null;
    // 解除锁定后立即推进到下一首，避免当前歌曲被重复一次
    skipSong();
  } else if (store.current) {
    // 切到单曲循环：锁定当前正在播放的曲目
    repeatItem = store.current;
  }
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
