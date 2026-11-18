<template>
    <div SongRequestPage class="ui-page">
        <header class="ui-page-header">
            <div>
                <h1 class="ui-page-title">在线点歌</h1>
                <p class="ui-page-subtitle">识别直播间弹幕指令搜索并播放歌曲 · 同一时间仅运行一个音乐平台</p>
            </div>
            <el-switch v-model="store.enabled" active-text="已开启" inactive-text="已关闭" />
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
                        <el-button size="small" plain @click="cookieDialogVisible = true">导入 Cookie</el-button>
                        <el-button size="small" type="warning" plain @click="clearCookie">清除登录</el-button>
                    </div>
                    <p class="ui-hint">登录窗口与当前工具共用浏览器会话，登录成功后 Cookie 会自动保存；也可直接粘贴该站点的 Cookie。</p>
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
                <el-input v-model="manualSong" placeholder="输入歌名，如 安河桥" @keydown.enter="manualRequest" />
                <el-button size="small" type="primary" @click="manualRequest">手动点歌</el-button>
            </div>
            <div class="volume-row">
                <span class="ui-hint">音量</span>
                <el-slider v-model="volumeLocal" :min="0" :max="100" :show-tooltip="false" @change="onVolumeChange" />
            </div>
            <p class="ui-hint">观众在弹幕发送「{{ store.command || '点歌' }} 歌名」即可加入队列；切换平台会停止当前播放并清空队列。</p>
        </div>

        <div class="ui-panel">
            <h2 class="ui-section-title">播放队列</h2>
            <div v-if="store.current" class="now-playing">
                <div class="now-playing__info">
                    <span class="now-playing__label">正在播放 · {{ platformName(store.current.platform) }}</span>
                    <span class="now-playing__title">{{ store.current.song.name }} - {{ store.current.song.singer }}</span>
                    <span class="ui-hint">由 {{ store.current.requester }} 点播</span>
                </div>
                <div class="ui-toolbar">
                    <el-button size="small" plain @click="skipSong">下一首</el-button>
                    <el-button size="small" plain @click="stopSong">停止</el-button>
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
                </div>
            </div>
            <div v-if="store.lastError" class="ui-notice is-warning" role="alert">
                {{ store.lastError }}
            </div>
        </div>

        <el-dialog v-model="cookieDialogVisible" :title="`导入 ${currentPlatform.name} Cookie`" width="520px">
            <p class="ui-hint">在浏览器登录 {{ currentPlatform.name }} 后，复制该站点的整条 Cookie 粘贴到此处。</p>
            <el-input
                v-model="cookieInput"
                type="textarea"
                :rows="6"
                :placeholder="currentPlatform.cookiePlaceholder"
            />
            <template #footer>
                <el-button @click="cookieDialogVisible = false">取消</el-button>
                <el-button type="primary" @click="importCookie">导入</el-button>
            </template>
        </el-dialog>
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { useMusicStore } from '../../store/music';
import type { MusicQueueItem } from '../../store/music';
import type { MusicPlatformId } from '../../typings/electron';
import {
  playSongNow,
  refreshMusicCookieStatus,
  requestSong,
  setVolume,
  skipSong,
  stopSong,
  switchMusicPlatform,
} from '../../features/songRequest';

const store = useMusicStore();

const platformOptions: Array<{
  id: MusicPlatformId;
  name: string;
  cookiePlaceholder: string;
}> = [
  { id: 'qq', name: 'QQ 音乐', cookiePlaceholder: 'uin=...; p_skey=...; skey=...' },
  { id: 'netease', name: '网易云音乐', cookiePlaceholder: 'MUSIC_U=...; MUSIC_N=...' },
  { id: 'kugou', name: '酷狗音乐', cookiePlaceholder: 't=...; KugooID=...; kg_mid=...' },
];

const activePlatform = ref<MusicPlatformId>(store.platform);
watch(() => store.platform, (value) => { activePlatform.value = value; });

const currentPlatform = computed(
  () => platformOptions.find((option) => option.id === activePlatform.value) || platformOptions[0]
);
const cookieState = computed(() => store.cookieStates[activePlatform.value]);

const manualSong = ref('');
const cookieDialogVisible = ref(false);
const cookieInput = ref('');
const volumeLocal = ref(Math.round(store.volume * 100));

const platformName = (id: MusicPlatformId) =>
  platformOptions.find((option) => option.id === id)?.name || id;

const onTabChange = (name: string | number) => switchMusicPlatform(name as MusicPlatformId);

const openLogin = () => window.electronAPI.openMusicLogin(activePlatform.value);

const refreshCookie = async () => {
  const status = await refreshMusicCookieStatus(activePlatform.value);
  if (!status) {
    ElMessage.error('读取登录态失败');
    return;
  }
  ElMessage.info(status.loggedIn ? `已登录${status.account ? `（${status.account}）` : ''}` : '未登录');
};

const importCookie = async () => {
  const status = await window.electronAPI.musicImportCookie(activePlatform.value, cookieInput.value);
  await refreshMusicCookieStatus(activePlatform.value);
  if (status.loggedIn) {
    cookieDialogVisible.value = false;
    cookieInput.value = '';
    ElMessage.success('Cookie 已导入，登录成功');
  } else {
    ElMessage.warning('未识别到有效登录 Cookie，请检查后重试');
  }
};

const clearCookie = async () => {
  const result = await window.electronAPI.musicClearSession(activePlatform.value);
  await refreshMusicCookieStatus(activePlatform.value);
  ElMessage.success(`已清除 ${result.removed} 条 Cookie`);
};

const manualRequest = async () => {
  const name = manualSong.value.trim();
  console.log('[点歌页] 手动点歌点击', { name, platform: store.platform, command: store.command, enabled: store.enabled });
  window.electronAPI.probeLog?.(`[music] 手动点歌点击 name=${name} platform=${store.platform} command=${store.command} enabled=${store.enabled}`);
  if (!name) {
    ElMessage.warning('请输入歌名');
    return;
  }
  const result = await requestSong(`${store.command || '点歌'} ${name}`, '手动', { ignoreEnabled: true });
  console.log('[点歌页] 手动点歌结果', result);
  if (result.ok) {
    ElMessage.success(result.message);
    manualSong.value = '';
  } else {
    ElMessage.warning(result.message);
  }
};

const onVolumeChange = (value: number | string) => setVolume(Number(value) / 100);
const playQueuedSong = (item: MusicQueueItem) => playSongNow(item);

let statusTimer: ReturnType<typeof setInterval> | null = null;

onMounted(() => {
  window.electronAPI.onMusicLoginChanged?.((platform) => {
    if (platform === activePlatform.value) void refreshMusicCookieStatus(platform);
  });
  statusTimer = setInterval(() => {
    void refreshMusicCookieStatus(activePlatform.value);
  }, 5000);
  void refreshMusicCookieStatus(activePlatform.value);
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
}

.platform-tabs {
    :deep(.el-tabs__header) { margin-bottom: 0; }
    :deep(.el-tabs__content) { padding-top: var(--ui-space-3); }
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
}

.volume-row {
    display: flex;
    align-items: center;
    gap: var(--ui-space-3);
    margin-top: var(--ui-space-3);

    .ui-hint { margin: 0; flex-shrink: 0; }
    :deep(.el-slider) { flex: 1 1 auto; }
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
</style>
