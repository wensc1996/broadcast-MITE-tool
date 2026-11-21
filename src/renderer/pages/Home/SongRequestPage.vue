<template>
    <div SongRequestPage class="ui-page">
        <header class="ui-page-header">
            <div>
                <h1 class="ui-page-title">在线点歌</h1>
                <p class="ui-page-subtitle">识别直播间弹幕指令搜索并播放歌曲 · 同一时间仅运行一个音乐平台</p>
            </div>
            <div class="ui-toolbar">
                <el-switch v-model="store.enabled" active-text="已开启" inactive-text="已关闭" />
                <el-button size="small" plain @click="toggleSongRequestWindow">
                    {{ store.isOpenSongRequestWindow ? '关闭' : '开启' }}点歌独立窗口
                </el-button>
            </div>
        </header>

        <el-tabs v-model="activePlatform" class="platform-tabs" type="card" @tab-change="onTabChange">
            <el-tab-pane v-for="option in platformOptions" :key="option.id" :label="option.name" :name="option.id">
                <div class="ui-panel platform-panel">
                    <div class="panel-heading">
                        <h2 class="ui-section-title">{{ option.name }} 登录</h2>
                        <span class="ui-hint">
                            {{ cookieState.loggedIn ? `已登录${cookieState.account ? `（${cookieState.account}）` : ''}` : '未登录，播放前请先登录' }}
                        </span>
                    </div>
                    <div v-if="!cookieState.loggedIn && store.cookieReasons[option.id]" class="ui-hint login-reason">
                        {{ store.cookieReasons[option.id] }}
                    </div>
                    <div class="ui-toolbar">
                        <el-button size="small" type="primary" plain @click="openLogin">打开登录窗口</el-button>
                        <el-button size="small" plain @click="refreshCookie">刷新状态</el-button>
                        <el-button size="small" type="warning" plain @click="clearCookie">清除登录</el-button>
                    </div>
                    <p class="ui-hint">打开登录窗口完成登录后，系统会自动获取登录状态并关闭窗口，无需手动导入。</p>
                </div>
            </el-tab-pane>
        </el-tabs>

        <div class="ui-panel">
            <h2 class="ui-section-title">点歌设置</h2>
            <div class="command-row">
                <span class="ui-hint">弹幕指令前缀</span>
                <el-input v-model="store.command" size="small" placeholder="点歌" />
            </div>
            <div class="manual-row">
                <span class="ui-hint">手动点歌</span>
                <el-select-v2
                    v-model="selectedSongKey"
                    :options="searchOptions"
                    :remote-method="onSearchSongs"
                    :loading="searchLoading"
                    filterable
                    remote
                    clearable
                    placeholder="输入歌名或歌手搜索当前平台"
                    class="song-search"
                    @change="onSelectSong"
                >
                    <template #default="{ item }">
                        <div class="song-option">
                            <span class="song-option__name">{{ item.song.name }}</span>
                            <span class="song-option__meta">{{ formatSongMeta(item.song) }}</span>
                            <span class="song-option__duration">{{ formatDuration(item.song.duration) }}</span>
                        </div>
                    </template>
                </el-select-v2>
            </div>
            <div class="volume-row">
                <span class="ui-hint">音量</span>
                <el-slider v-model="volumeLocal" :min="0" :max="100" :show-tooltip="false" @change="onVolumeChange" />
            </div>
            <p class="ui-hint">观众在弹幕发送「{{ store.command || '点歌' }} 歌名」即可加入队列；切换平台会停止当前播放并清空队列。</p>
        </div>

        <div class="ui-panel">
            <div class="queue-header">
                <h2 class="ui-section-title">点歌队列（优先播放）</h2>
                <div class="queue-header__controls">
                    <el-button size="small" plain :disabled="!store.current" @click="togglePause">
                        {{ store.paused ? '继续' : '暂停' }}
                    </el-button>
                    <el-button size="small" plain :disabled="!store.current" @click="skipSong">下一首</el-button>
                    <el-button size="small" plain :disabled="!store.current" @click="stopSong">停止</el-button>
                    <el-radio-group :model-value="store.repeatMode" size="small" @update:model-value="onRepeatModeChange">
                        <el-radio-button value="list">列表循环</el-radio-button>
                        <el-radio-button value="single">单曲循环</el-radio-button>
                    </el-radio-group>
                </div>
            </div>
            <div v-if="store.current" class="now-playing">
                <div class="now-playing__info">
                    <span class="now-playing__label">
                        正在播放{{ store.paused ? '（已暂停）' : '' }} · {{ store.current.source === 'playlist' ? '歌单' : '点歌' }} · {{ platformName(store.current.platform) }}
                    </span>
                    <span class="now-playing__title">{{ store.current.song.name }} - {{ store.current.song.singer }}</span>
                    <span class="ui-hint">{{ store.current.source === 'playlist' ? '来自歌单' : `由 ${store.current.requester} 点播` }}</span>
                    <div v-if="store.lyricLines.length" ref="lyricBox" class="lyric-box">
                        <div
                            v-for="(line, index) in store.lyricLines"
                            :key="index"
                            class="lyric-line"
                            :class="{ 'is-current': index === store.lyricIndex }"
                        >{{ line.text }}</div>
                    </div>
                </div>
            </div>
            <div v-else class="ui-empty">
                <span>当前没有正在播放的歌曲</span>
                <span>开启点歌后，发送弹幕或在上方手动点歌</span>
            </div>
            <div v-if="store.queue.length" class="queue-list">
                <div class="queue-item" v-for="item in store.queue" :key="item.key">
                    <span class="queue-item__name">{{ item.song.name }} - {{ item.song.singer }}</span>
                    <span class="ui-hint">{{ item.requester }}</span>
                    <el-button link size="small" @click="playQueuedSong(item)">立即播放</el-button>
                    <el-button link size="small" type="danger" title="从队列移除" @click="removeQueuedSong(item.key)">
                        <el-icon><Delete /></el-icon>
                    </el-button>
                </div>
            </div>
            <div v-if="store.lastError" class="ui-notice is-warning" role="alert">
                {{ store.lastError }}
            </div>
        </div>

        <div v-if="store.platform === 'qq' || store.platform === 'netease' || store.platform === 'kugou'" class="ui-panel">
            <div class="panel-heading playlist-heading">
                <h2 class="ui-section-title">{{ platformName(store.platform) }}歌单</h2>
                <div class="playlist-heading__right">
                    <el-radio-group v-if="playlistView === 'list' && hasPlaylistCategory" v-model="playlistTab" size="small">
                        <el-radio-button value="created">自建歌单</el-radio-button>
                        <el-radio-button value="collected">收藏歌单</el-radio-button>
                    </el-radio-group>
                    <el-button v-if="playlistView === 'list'" size="small" plain :loading="store.playlistLoading" @click="refreshPlaylists">刷新歌单</el-button>
                    <el-button v-else size="small" plain @click="backToPlaylists">返回歌单</el-button>
                </div>
            </div>

            <template v-if="playlistView === 'list'">
                <p class="ui-hint">点卡片查看歌曲，点卡片上的「播放整个歌单」按钮切换播放歌单；点歌优先，队列播完自动续播歌单。</p>
                <div v-if="store.playlistError" class="ui-notice is-warning" role="alert">
                    {{ store.playlistError }}
                </div>
                <div v-if="!filteredPlaylists.length && !store.playlistLoading" class="ui-empty">
                    <span>{{ cookieState.loggedIn ? '该分类暂无歌单' : `登录${platformName(store.platform)}后自动展示你的歌单` }}</span>
                </div>
                <div class="playlist-cards">
                    <div
                        v-for="playlist in filteredPlaylists"
                        :key="playlist.id"
                        class="playlist-card"
                        :class="{ 'is-active': playlist.id === store.activePlaylistId }"
                        @click="choosePlaylist(playlist)"
                    >
                        <div class="playlist-card__cover">
                            <img v-if="playlist.cover" :src="playlist.cover" :alt="playlist.name" loading="lazy" />
                            <div v-else class="playlist-card__placeholder">
                                <el-icon><List /></el-icon>
                            </div>
                            <span v-if="playlist.id === store.activePlaylistId" class="playlist-card__badge">正在使用</span>
                            <el-button
                                class="playlist-card__play"
                                type="primary"
                                size="small"
                                circle
                                title="播放整个歌单"
                                @click.stop="startPlaylist(playlist)"
                            >
                                <el-icon><VideoPlay /></el-icon>
                            </el-button>
                        </div>
                        <div class="playlist-card__name" :title="playlist.name">{{ playlist.name }}</div>
                        <div class="playlist-card__meta">{{ playlist.count }} 首</div>
                    </div>
                </div>
            </template>

            <template v-else>
                <div class="playlist-songs__head">
                    <div class="ui-hint">
                        <strong>{{ browsingPlaylistName }}</strong> · {{ browsingSongs.length }} 首
                        <span v-if="store.playlistActive && browsingPlaylist?.id === store.activePlaylistId"> · 正在作为背景播放</span>
                    </div>
                    <div class="ui-toolbar">
                        <el-checkbox :model-value="store.loopPlaylist" @update:model-value="onLoopChange">播完循环</el-checkbox>
                        <el-button size="small" type="primary" plain @click="playActivePlaylist">播放整个歌单</el-button>
                    </div>
                </div>
                <div v-if="browsingPlaylist && browsingPlaylist.id === store.activePlaylistId" class="ui-hint browse-hint">
                    当前正在播放此歌单
                </div>
                <div class="song-list">
                    <div
                        v-for="(song, index) in browsingSongs"
                        :key="`${song.id}-${index}`"
                        class="song-item"
                        :class="{ 'is-current': browsingPlaylist?.id === store.activePlaylistId && isPlaylistCurrent(index) }"
                        @click="playFrom(index)"
                    >
                        <span class="song-item__index">{{ index + 1 }}</span>
                        <span class="song-item__name">{{ song.name }} - {{ song.singer }}</span>
                    </div>
                </div>
            </template>
        </div>

    </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { useMusicStore } from '../../store/music';
import type { MusicQueueItem } from '../../store/music';
import { openChildWindowWithSavedSize } from '../../services/liveService';
import type { MusicPlatformId, MusicPlaylist, MusicSong } from '../../typings/electron';
import {
  loadPlaylists,
  playPlaylist,
  playPlaylistSong,
  queryPlaylistSongs,
  playSongNow,
  removeQueuedSong,
  refreshMusicCookieStatus,
  requestSelectedSong,
  searchCurrentPlatformSongs,
  setLoopPlaylist,
  setRepeatMode,
  setVolume,
  skipSong,
  stopSong,
  switchMusicPlatform,
  togglePause,
} from '../../features/songRequest';

const store = useMusicStore();

/** 开启/关闭点歌独立窗口 */
const toggleSongRequestWindow = () => {
  store.isOpenSongRequestWindow = !store.isOpenSongRequestWindow;
  if (store.isOpenSongRequestWindow) {
    openChildWindowWithSavedSize('/Child/SongRequestWindow');
  } else {
    window.electronAPI.windowAction('close', '/Child/SongRequestWindow');
  }
};

const platformOptions: Array<{
  id: MusicPlatformId;
  name: string;
}> = [
  { id: 'qq', name: 'QQ 音乐' },
  { id: 'netease', name: '网易云音乐' },
  { id: 'kugou', name: '酷狗音乐' },
];

const activePlatform = ref<MusicPlatformId>(store.platform);
watch(() => store.platform, (value) => {
  activePlatform.value = value;
  searchOptions.value = [];
  selectedSongKey.value = '';
  if (value === 'kugou') void loadPlaylists();
});

// 只在平台或登录态真正变化时重载歌单；登录态轮询本身不应触发
const playlistLoginKey = computed(() => {
  const platform = store.platform;
  const loggedIn =
    platform === 'kugou' ||
    ((platform === 'qq' || platform === 'netease') && store.cookieStates[platform]?.loggedIn);
  return `${platform}:${loggedIn ? '1' : '0'}`;
});
watch(playlistLoginKey, (key) => {
  const [platform, flag] = key.split(':');
  if (flag === '1' && (platform === 'qq' || platform === 'netease' || platform === 'kugou')) {
    void loadPlaylists();
  }
});

const cookieState = computed(() => store.cookieStates[activePlatform.value]);

const volumeLocal = ref(Math.round(store.volume * 100));

/** 手动点歌：当前平台远程搜索下拉 */
interface SongSearchOption {
  value: string;
  label: string;
  platform: MusicPlatformId;
  song: MusicSong;
}
const searchOptions = ref<SongSearchOption[]>([]);
const searchLoading = ref(false);
const selectedSongKey = ref('');
const lyricBox = ref<HTMLElement | null>(null);

// 当前歌词行变化时，把它滚动到歌词框中部
watch(() => store.lyricIndex, async (index) => {
  if (index < 0) return;
  await nextTick();
  // 等一帧，确保 .is-current 的样式变更已反映到布局后再测量
  requestAnimationFrame(() => {
    const box = lyricBox.value;
    if (!box) return;
    const active = box.querySelector('.lyric-line.is-current') as HTMLElement | null;
    if (!active) return;
    // 用实时渲染矩形计算相对滚动容器的偏移，避免 offsetTop 参照系错误
    const boxRect = box.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    const target = box.scrollTop + (activeRect.top - boxRect.top) - (box.clientHeight - activeRect.height) / 2;
    box.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
  });
});

const platformName = (id: MusicPlatformId) =>
  platformOptions.find((option) => option.id === id)?.name || id;

const onTabChange = (name: string | number) => {
  playlistTab.value = 'created';
  switchMusicPlatform(name as MusicPlatformId);
};

const openLogin = () => window.electronAPI.openMusicLogin(activePlatform.value);

const refreshCookie = async () => {
  const status = await refreshMusicCookieStatus(activePlatform.value);
  if (!status) {
    ElMessage.error('读取登录态失败');
    return;
  }
  ElMessage.info(status.loggedIn ? `已登录${status.account ? `（${status.account}）` : ''}` : '未登录');
};

const clearCookie = async () => {
  const result = await window.electronAPI.musicClearSession(activePlatform.value);
  await refreshMusicCookieStatus(activePlatform.value);
  ElMessage.success(`已清除 ${result.removed} 条 Cookie`);
};

const formatDuration = (seconds: number) => {
  if (!seconds || seconds <= 0) return '';
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${minutes}:${String(rest).padStart(2, '0')}`;
};

const formatSongMeta = (song: MusicSong) =>
  [song.singer, song.album].filter(Boolean).join(' · ');

const onSearchSongs = async (keyword: string) => {
  if (!keyword.trim()) {
    searchOptions.value = [];
    return;
  }
  searchLoading.value = true;
  try {
    const items = await searchCurrentPlatformSongs(keyword);
    searchOptions.value = items.map((item) => ({
      value: item.key,
      label: `${item.song.name} - ${item.song.singer}`,
      platform: item.platform,
      song: item.song,
    }));
  } catch (error) {
    searchOptions.value = [];
    ElMessage.warning(`搜索失败：${String(error)}`);
  } finally {
    searchLoading.value = false;
  }
};

const onSelectSong = (value: string) => {
  if (!value) return;
  const option = searchOptions.value.find((item) => item.value === value);
  if (!option) return;
  void requestSelectedSong(option.platform, option.song, '手动').then((result) => {
    if (result.ok) ElMessage.success(result.message);
    else ElMessage.warning(result.message);
    selectedSongKey.value = '';
  });
};

const onVolumeChange = (value: number | string) => setVolume(Number(value) / 100);
const playQueuedSong = (item: MusicQueueItem) => playSongNow(item);

/** 歌单区视图：list=卡片列表，songs=歌单歌曲二级页 */
const playlistView = ref<'list' | 'songs'>('list');
/** 歌单分类 tab（QQ 音乐、网易云音乐有自建/收藏区分） */
const playlistTab = ref<'created' | 'collected'>('created');
const hasPlaylistCategory = computed(() => store.platform === 'qq' || store.platform === 'netease');
const filteredPlaylists = computed(() =>
  hasPlaylistCategory.value
    ? store.playlists.filter((item) => (item.source || 'created') === playlistTab.value)
    : store.playlists
);
/** 正在浏览（查看）的歌单，仅用于展示，切换播放由「播放整个歌单」触发 */
const browsingPlaylist = ref<MusicPlaylist | null>(null);
const browsingSongs = ref<MusicSong[]>([]);

const activePlaylistName = computed(
  () => store.playlists.find((item) => item.id === store.activePlaylistId)?.name || '已选歌单'
);
const browsingPlaylistName = computed(() => browsingPlaylist.value?.name || '歌单');
const isPlaylistCurrent = (index: number) =>
  store.current?.source === 'playlist' && store.current.playlistIndex === index;

const refreshPlaylists = async () => {
  const ok = await loadPlaylists();
  if (!ok) ElMessage.warning(store.playlistError || '获取歌单失败');
};

/** 点击歌单卡片：只查询歌曲用于展示，不更换当前播放歌单 */
const choosePlaylist = async (playlist: MusicPlaylist) => {
  const songs = await queryPlaylistSongs(playlist.id);
  if (!songs) {
    ElMessage.warning(store.playlistError || '载入歌单失败');
    return;
  }
  browsingPlaylist.value = playlist;
  browsingSongs.value = songs;
  playlistView.value = 'songs';
};

const backToPlaylists = () => { playlistView.value = 'list'; };

/** 播放整个歌单：真正切换当前播放歌单。可由卡片悬浮按钮或二级页按钮触发 */
const startPlaylist = async (playlist: MusicPlaylist) => {
  const ok = await playPlaylist(playlist);
  if (ok) ElMessage.success(`开始播放「${playlist.name}」`);
  else ElMessage.warning(store.playlistError || '播放歌单失败');
};

const playActivePlaylist = async () => {
  if (browsingPlaylist.value) await startPlaylist(browsingPlaylist.value);
};

/** 二级页点某首歌：切换播放歌单并从该首开始 */
const playFrom = (index: number) => {
  if (!browsingPlaylist.value) return;
  playPlaylistSong(index, {
    id: browsingPlaylist.value.id,
    songs: browsingSongs.value,
  });
};
const onLoopChange = (value: number | boolean) => setLoopPlaylist(Boolean(value));
const onRepeatModeChange = (value: 'single' | 'list') => setRepeatMode(value);

let statusTimer: ReturnType<typeof setInterval> | null = null;

onMounted(() => {
  window.electronAPI.onMusicLoginChanged?.((platform) => {
    if (platform === activePlatform.value) void refreshMusicCookieStatus(platform);
  });
  statusTimer = setInterval(() => {
    void refreshMusicCookieStatus(activePlatform.value);
  }, 5000);
  void refreshMusicCookieStatus(activePlatform.value);
  if (
    store.platform === 'kugou' ||
    ((store.platform === 'qq' || store.platform === 'netease') && store.cookieStates[store.platform].loggedIn)
  ) {
    void loadPlaylists();
  }
});

onUnmounted(() => {
  if (statusTimer) clearInterval(statusTimer);
});
</script>

<style scoped lang="less">
div[SongRequestPage] {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-4);
    min-width: 0;
    // 覆盖全局 .ui-page 的 margin:0 auto：父级 .page-content 已在 .main-shell 内居中限宽，
    // 这里再叠加 auto 外边距会在内容较宽时把横向可滚动区撑出来，产生多余横向滚动条。
    margin: 0;
}

.platform-tabs {
    :deep(.el-tabs__header) { margin-bottom: 0; }
    :deep(.el-tabs__content) { padding-top: var(--ui-space-3); min-width: 0; }
}

.login-reason {
    margin-top: var(--ui-space-2);
    color: var(--ui-warning, #e6a23c);
}

.platform-panel {
    .panel-heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--ui-space-2);

        .ui-section-title { margin: 0; }
        .ui-hint { margin: 0; }
    }
}

.command-row,
.manual-row {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    margin-top: var(--ui-space-2);

    .ui-hint { margin: 0; flex-shrink: 0; }
    :deep(.el-input) { flex: 1 1 auto; min-width: 120px; }
    :deep(.el-select-v2) { flex: 1 1 auto; min-width: 0; }
}

.song-option {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    min-width: 0;

    &__name {
        flex: 0 1 auto;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    &__meta {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: var(--ui-font-xs);
        color: var(--ui-text-secondary);
    }

    &__duration {
        flex-shrink: 0;
        font-size: var(--ui-font-xs);
        color: var(--ui-text-muted);
        font-variant-numeric: tabular-nums;
    }
}

.volume-row {
    display: flex;
    align-items: center;
    gap: var(--ui-space-3);
    margin-top: var(--ui-space-3);

    .ui-hint { margin: 0; flex-shrink: 0; }
    :deep(.el-slider) { flex: 1 1 auto; min-width: 0; }
}

.now-playing {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--ui-space-2);
    padding: var(--ui-space-3);
    background: var(--ui-surface-raised);
    border: 1px solid var(--ui-border);
    border-radius: var(--ui-radius-sm);

    &__info {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
    }

    &__label {
        font-size: var(--ui-font-xs);
        color: var(--ui-text-muted);
    }

    &__title {
        font-size: var(--ui-font-md);
        font-weight: 600;
        color: var(--ui-text);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
}

.lyric-box {
    position: relative;
    height: 96px;
    overflow-y: auto;
    margin-top: var(--ui-space-2);
    padding: 2px 8px 2px 0;
    mask-image: linear-gradient(to bottom, transparent, #000 25%, #000 75%, transparent);
    scroll-behavior: smooth;

    &::-webkit-scrollbar { width: 0; }
}

.lyric-line {
    height: 22px;
    line-height: 22px;
    font-size: var(--ui-font-xs, 12px);
    color: var(--ui-text-muted, #909399);
    transition: color 0.2s, font-weight 0.2s;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;

    &.is-current {
        color: var(--ui-primary, #409eff);
        font-weight: 600;
        // 不放大字号、不改变行高，避免切换时整列位置跳动导致滚动错位
    }
}

.queue-list {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-1);
    margin-top: var(--ui-space-3);
}

.queue-item {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    padding: var(--ui-space-1) var(--ui-space-2);
    background: var(--ui-surface-raised);
    border-radius: var(--ui-radius-sm);

    &__name {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .ui-hint { margin: 0; flex-shrink: 0; }
}

.playlist-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--ui-space-2);
    flex-wrap: wrap;

    .ui-section-title { margin: 0; }

    &__right {
        display: flex;
        align-items: center;
        gap: var(--ui-space-2);
        flex-wrap: wrap;
    }
}

.queue-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--ui-space-3);
    flex-wrap: wrap;
    margin-bottom: var(--ui-space-3);

    .ui-section-title { margin: 0; }

    &__controls {
        display: flex;
        align-items: center;
        gap: var(--ui-space-2);
        flex-wrap: wrap;
    }
}

.playlist-cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: var(--ui-space-3);
    margin-top: var(--ui-space-3);
    min-width: 0;
}

.playlist-card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    padding: var(--ui-space-2);
    background: var(--ui-surface-raised);
    border: 1px solid transparent;
    border-radius: var(--ui-radius-sm);
    cursor: pointer;
    transition: border-color 0.15s, transform 0.15s;

    &:hover { transform: translateY(-2px); border-color: var(--ui-primary, #409eff); }
    &.is-active { border-color: var(--ui-primary, #409eff); }

    &__cover {
        position: relative;
        width: 100%;
        aspect-ratio: 1 / 1;
        overflow: hidden;
        border-radius: var(--ui-radius-sm);
        background: var(--ui-surface, #f5f7fa);

        img { width: 100%; height: 100%; object-fit: cover; display: block; }
    }

    &__placeholder {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 32px;
        color: var(--ui-text-muted, #909399);
        background: linear-gradient(135deg, var(--ui-surface-raised, #eef1f6), var(--ui-surface, #dfe6f0));
    }

    &__badge {
        position: absolute;
        right: 4px;
        bottom: 4px;
        padding: 1px 6px;
        font-size: var(--ui-font-xs, 12px);
        color: #fff;
        background: var(--ui-primary, #409eff);
        border-radius: 10px;
    }

    &__play {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%) scale(0.9);
        opacity: 0;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
        transition: opacity 0.15s, transform 0.15s;
    }

    &:hover &__play,
    &:focus-within &__play {
        opacity: 1;
        transform: translate(-50%, -50%) scale(1);
    }

    &__name {
        font-size: var(--ui-font-sm, 14px);
        font-weight: 600;
        color: var(--ui-text);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    &__meta {
        font-size: var(--ui-font-xs, 12px);
        color: var(--ui-text-muted);
    }
}

.playlist-songs {
    margin-top: var(--ui-space-3);
    padding-top: var(--ui-space-3);
    border-top: 1px solid var(--ui-border);

    &__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--ui-space-2);
        flex-wrap: wrap;

        .ui-hint { margin: 0; }
    }
}

.song-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: var(--ui-space-2);
    max-height: 320px;
    overflow-y: auto;
}

.song-item {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    padding: 4px var(--ui-space-2);
    border-radius: var(--ui-radius-sm);
    cursor: pointer;

    &:hover { background: var(--ui-surface-raised); }
    &.is-current { color: var(--ui-primary, #409eff); background: var(--ui-surface-raised); }

    &__index {
        flex: 0 0 28px;
        text-align: right;
        color: var(--ui-text-muted);
        font-size: var(--ui-font-xs);
    }

    &__name {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
}
</style>
