<template>
    <div SongRequestWindow
        :style="{ zoom: fontScale }"
        @mouseenter="handleIgnoreMouse(true)"
        @mouseleave="handleIgnoreMouse(false)">
        <div class="song-window">
            <div class="meta-line">
                <span class="meta-platform" :class="musicStore.enabled ? 'is-on' : 'is-off'">
                    {{ platformName(musicStore.platform) }}
                </span>
                <span class="command-line">弹幕「{{ musicStore.command || '点歌' }} 歌名」点歌</span>
                <span v-if="musicStore.paused" class="meta-paused">已暂停</span>
            </div>

            <div class="current-area">
                <div class="song-line" v-if="musicStore.current">
                    <span class="song-name">{{ musicStore.current.song.name }}</span>
                    <span class="song-singer">- {{ musicStore.current.song.singer }}</span>
                </div>
                <div class="song-line empty" v-else>暂无播放</div>

                <div v-if="musicStore.playlistActive && activePlaylistName" class="playlist-line">
                    背景歌单：{{ activePlaylistName }}
                </div>

                <div class="lyric-line">
                    <span v-if="currentLyric" class="lyric-text">{{ currentLyric }}</span>
                    <span v-else class="muted">♪</span>
                </div>
            </div>

            <div class="queue-area">
                <div class="queue" v-if="musicStore.queue.length">
                    <div class="queue-row" v-for="item in musicStore.queue" :key="item.key">
                        <span class="queue-name">{{ item.song.name }} - {{ item.song.singer }}</span>
                        <span class="queue-requester">{{ item.requester }}</span>
                    </div>
                </div>
                <div class="queue-empty muted" v-else>点歌队列为空</div>
            </div>
        </div>
    </div>
</template>
<script setup lang="ts">
import { computed, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import { useMusicStore } from '../../../store/music';
import { useSettingsHikeStore } from '../../../store/settingsHike';

const route = useRoute();
const musicStore = useMusicStore();

const platformOptions: Array<{ id: string; name: string }> = [
    { id: 'qq', name: 'QQ音乐' },
    { id: 'netease', name: '网易云音乐' },
    { id: 'kugou', name: '酷狗音乐' },
];
const platformName = (id: string) => platformOptions.find((item) => item.id === id)?.name || id;

// 主窗口通过 BroadcastChannel 广播 music 状态，子窗口只接收、不广播
const channel = new BroadcastChannel('windowSync');
channel.addEventListener('message', (event) => {
    if (event.data.type === 'update-music') {
        Object.assign(musicStore.$state, JSON.parse(event.data.data.state));
    }
});

const currentLyric = computed(() => {
    const index = musicStore.lyricIndex;
    return index >= 0 && index < musicStore.lyricLines.length
        ? musicStore.lyricLines[index].text
        : '';
});

const activePlaylistName = computed(
    () => musicStore.playlists.find((item) => item.id === musicStore.activePlaylistId)?.name || ''
);

const settingsHikeStore = useSettingsHikeStore();
const settingStore = settingsHikeStore.getCurrentPathSetting(route);
const fontScale = computed(() => settingStore?.fontScale ?? 1);
const handleIgnoreMouse = (flag: boolean) => {
    if (flag && settingStore?.onTop) {
        window.electronAPI.setIgnoreMouseEvent(true, { forward: true }, route.path);
    } else {
        window.electronAPI.setIgnoreMouseEvent(false, { forward: true }, route.path);
    }
};

onUnmounted(() => channel.close());
</script>
<style lang="less">
div[SongRequestWindow] {
    padding: 7px 9px;
    color: #fff;
    font-size: 14px;

    .song-window {
        display: flex;
        flex-direction: column;
        gap: 3px;
    }

    .muted { color: rgba(255, 255, 255, 0.4); }

    .meta-line {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        line-height: 18px;

        .meta-platform {
            flex-shrink: 0;
            font-weight: bold;
            &.is-on { color: rgb(12, 225, 12); }
            &.is-off { color: rgba(255, 255, 255, 0.5); }
        }
        .command-line {
            flex: 1;
            min-width: 0;
            text-align: right;
            color: #ff7a6b;
            font-size: 15px;
            font-weight: 600;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .meta-paused { flex-shrink: 0; color: #fb625f; }
    }

    .current-area {
        padding-bottom: 4px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.15);
    }

    .queue-area {
        padding-top: 4px;
    }

    .song-line {
        display: flex;
        align-items: baseline;
        gap: 4px;
        line-height: 23px;
        overflow: hidden;
        white-space: nowrap;

        .song-name {
            font-size: 18px;
            font-weight: bold;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .song-singer {
            flex-shrink: 0;
            font-size: 13px;
            color: rgba(255, 255, 255, 0.6);
        }
        &.empty { color: rgba(255, 255, 255, 0.5); font-size: 15px; }
    }

    .playlist-line {
        font-size: 12px;
        line-height: 18px;
        color: rgba(255, 255, 255, 0.5);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .lyric-line {
        min-height: 21px;
        line-height: 21px;
        overflow: hidden;
        white-space: nowrap;

        .lyric-text {
            font-size: 15px;
            color: #409eff;
            font-weight: bold;
        }
    }

    .queue {
        display: flex;
        flex-direction: column;
        gap: 2px;
        max-height: 80px;
        overflow-y: auto;

        &::-webkit-scrollbar { width: 0; }
    }

    .queue-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 1px 4px;
        border-radius: 3px;
        background: rgba(255, 255, 255, 0.05);
        font-size: 13px;
        line-height: 18px;

        .queue-name {
            flex: 1;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .queue-requester {
            flex-shrink: 0;
            color: rgba(255, 255, 255, 0.45);
            font-size: 12px;
        }
    }

    .queue-empty { font-size: 13px; line-height: 18px; }
}
</style>
