<template>
    <div Home class="ui-page">
        <header class="ui-page-header">
            <div>
                <h1 class="ui-page-title">直播间控制台</h1>
                <div class="ui-page-subtitle">
                    账号 {{ userInfoStore.account }} · 有效期 {{ formatDate(new Date(userInfoStore.start_date)) }} 至 {{ formatDate(new Date(userInfoStore.end_date)) }}
                </div>
            </div>
            <span class="ui-status" :class="statusInfo.cls" role="status">{{ statusInfo.text }}</span>
        </header>

        <div class="main row">
            <section class="left flex1 fs-0" aria-label="直播间配置与信息">
                <div class="ui-panel">
                    <h2 class="ui-section-title">直播间配置</h2>
                    <label class="field-label" for="room-num">房间号</label>
                    <div class="room-row" :class="{ 'is-error': broadcastRoomMessage.rnFlag }">
                        <el-input
                            id="room-num"
                            v-model="broadcastRoomMessage.roomNum"
                            placeholder="请输入 8-12 位房间号"
                            aria-describedby="room-hint"
                            @keydown.enter="gotoConnect"
                        />
                        <el-button type="primary" @click="gotoConnect"
                            :loading="broadcastRoomMessage.connectCode == -100"
                            :disabled="broadcastRoomMessage.connectCode == 200">连接</el-button>
                        <el-tooltip v-if="isDev"
                            content="清除抖音用户信息（登录 Cookie）与房间缓存，用于重新验证登录流程" placement="top">
                            <el-button type="warning" plain @click="onClearDouyinUserInfo">清除登录</el-button>
                        </el-tooltip>
                    </div>
                    <div class="douyin-status">
                        <span class="douyin-status__dot" :class="liveState.douyinCookie.loggedIn ? 'is-on' : 'is-off'"></span>
                        <span class="douyin-status__label">
                            抖音账号：{{ liveState.douyinCookie.loggedIn ? '已登录' : '未登录' }}
                            <template v-if="liveState.douyinCookie.loggedIn">（{{ liveState.douyinCookie.count }} 条 Cookie）</template>
                        </span>
                        <el-button link size="small" @click="onRefreshDouyinStatus">刷新</el-button>
                        <el-button v-if="!liveState.douyinCookie.loggedIn" link size="small" type="primary" @click="openDouyinLogin">去登录</el-button>
                    </div>
                    <p class="ui-hint" id="room-hint">输入房间号后按回车可直接连接；连接前会先完成抖音登录与数据初始化。</p>
                    <div v-if="broadcastRoomMessage.rnFlag" class="ui-notice is-warning" role="alert">
                        请输入正确的房间号（8-12 位数字）
                    </div>
                    <div v-if="stageText" class="ui-notice is-warning" role="status">
                        <span>{{ stageText }}</span>
                        <div class="ui-toolbar" v-if="liveState.stage === 'login'">
                            <el-button size="small" @click="openDouyinLogin">打开登录窗口</el-button>
                            <el-button size="small" @click="cancelLoginWait">取消</el-button>
                        </div>
                    </div>
                </div>

                <div class="ui-panel">
                    <h2 class="ui-section-title">直播间信息</h2>
                    <div v-if="hasRoomInfo" class="room-info">
                        <div class="room-profile">
                            <img :src="broadcastRoomMessage.roomAvatar" :alt="broadcastRoomMessage.roomTitle + ' 头像'" />
                            <div>
                                <div class="room-name">{{ broadcastRoomMessage.roomTitle }}</div>
                                <div class="ui-hint">实时统计数据</div>
                            </div>
                        </div>
                        <div class="metric-grid">
                            <div class="metric" v-for="metric in roomMetrics" :key="metric.label">
                                <span class="metric__label">{{ metric.label }}</span>
                                <span class="metric__value ui-metric">{{ metric.value ?? '--' }}</span>
                            </div>
                        </div>
                    </div>
                    <div v-else class="ui-empty">
                        <span>尚未连接直播间</span>
                        <span>填写房间号并点击「连接」后显示实时数据</span>
                    </div>
                </div>
            </section>

            <section class="right flex1 fs-0" aria-label="实时消息">
                <div class="right-top">
                    <h2 class="ui-section-title">实时消息</h2>
                    <div class="tts-control">
                        <el-tooltip content="开启后朗读新到的弹幕和礼物" placement="top">
                            <div class="tts-switch">
                                <span>朗读弹幕</span>
                                <el-switch v-model="broadcastRoomMessage.chatTtsEnabled" size="small" />
                            </div>
                        </el-tooltip>
                        <el-popover
                            v-model:visible="ttsSettingsVisible"
                            placement="bottom-end"
                            :width="320"
                            trigger="click"
                        >
                            <template #reference>
                                <el-button circle class="tts-settings-btn" aria-label="语音播报设置">
                                    <el-icon><Setting /></el-icon>
                                </el-button>
                            </template>
                            <div class="tts-settings">
                                <div
                                    v-for="group in ttsSettingGroups"
                                    :key="group.key"
                                    class="tts-settings-group"
                                >
                                    <div class="tts-settings-title">{{ group.title }}播报</div>
                                    <div class="tts-settings-row">
                                        <span class="tts-settings-label">语音类别</span>
                                        <el-select
                                            v-model="group.config.voice"
                                            size="small"
                                            class="tts-settings-select"
                                        >
                                            <el-option
                                                v-for="voice in TTS_VOICES"
                                                :key="voice.value"
                                                :label="voice.label"
                                                :value="voice.value"
                                            />
                                        </el-select>
                                    </div>
                                    <div class="tts-settings-row">
                                        <span class="tts-settings-label">音速</span>
                                        <el-slider
                                            v-model="group.config.rate"
                                            :min="-50"
                                            :max="100"
                                            :step="1"
                                            :show-tooltip="false"
                                            class="tts-settings-slider"
                                        />
                                        <span class="tts-settings-value">{{ formatPercent(group.config.rate) }}</span>
                                    </div>
                                    <div class="tts-settings-row">
                                        <span class="tts-settings-label">音调</span>
                                        <el-slider
                                            v-model="group.config.pitch"
                                            :min="-100"
                                            :max="100"
                                            :step="1"
                                            :show-tooltip="false"
                                            class="tts-settings-slider"
                                        />
                                        <span class="tts-settings-value">{{ formatPitch(group.config.pitch) }}</span>
                                    </div>
                                    <div class="tts-settings-row">
                                        <span class="tts-settings-label">声音大小</span>
                                        <el-slider
                                            v-model="group.config.volume"
                                            :min="-100"
                                            :max="100"
                                            :step="1"
                                            :show-tooltip="false"
                                            class="tts-settings-slider"
                                        />
                                        <span class="tts-settings-value">{{ formatPercent(group.config.volume) }}</span>
                                    </div>
                                </div>
                            </div>
                        </el-popover>
                    </div>
                    <el-button size="small" plain @click="toggleChatListWindow">
                        {{ broadcastRoomMessage.isOpenChatListWindow ? '关闭' : '开启' }}独立窗口
                    </el-button>
                </div>
                <Right></Right>
            </section>
        </div>
    </div>
</template>

<script setup lang="ts">
import Right from './Right.vue';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { formatDate } from '../../utils/index';
import { useBroadcastRoomMessage, TTS_VOICES } from '../../store/broadcastRoomMessage';
import { useUserInfoStore } from '../../store/userInfo';
import {
  cancelLoginWait,
  clearDouyinUserInfo,
  gotoConnect,
  liveState,
  openDouyinLogin,
  refreshDouyinCookieStatus,
  toggleChatListWindow,
} from '../../services/liveService';

const broadcastRoomMessage = useBroadcastRoomMessage();
const userInfoStore = useUserInfoStore();
const isDev = import.meta.env.DEV;

/** 语音播报设置层 */
const ttsSettingsVisible = ref(false);
const ttsSettingGroups = computed(() => [
    { key: 'chat' as const, title: '弹幕', config: broadcastRoomMessage.ttsSettings.chat },
    { key: 'gift' as const, title: '礼物', config: broadcastRoomMessage.ttsSettings.gift },
]);
const formatPercent = (v: number) => `${v >= 0 ? '+' : ''}${v}%`;
const formatPitch = (v: number) => `${v >= 0 ? '+' : ''}${v}Hz`;

const statusInfo = computed(() => {
    switch (broadcastRoomMessage.connectCode) {
        case 200: return { text: '连接成功', cls: 'is-success' };
        case 400: return { text: '连接失败', cls: 'is-error' };
        case -100: return { text: '连接中…', cls: 'is-loading' };
        default: return { text: '未连接', cls: 'is-idle' };
    }
});

const hasRoomInfo = computed(() => broadcastRoomMessage.connectCode !== 100);

const roomMetrics = computed(() => [
    { label: '主播粉丝数', value: broadcastRoomMessage.followCount },
    { label: '累计观看', value: broadcastRoomMessage.totalUserCount },
    { label: '在线观众', value: broadcastRoomMessage.memberCount },
    { label: '点赞数', value: broadcastRoomMessage.likeCount },
]);

const stageText = computed(() => {
    switch (liveState.stage) {
        case 'login': return '第 1 步：请在抖音窗口完成登录，登录完成前不会获取任何消息';
        case 'init': return '第 2 步：登录完成，正在初始化房间数据…';
        case 'failed': return '连接未完成，请检查登录状态后重新点「连接」';
        default: return '';
    }
});

const onClearDouyinUserInfo = async () => {
    const result = await clearDouyinUserInfo();
    if (result.ok && result.remaining === 0) {
        ElMessage.success(`已清除 ${result.removed} 条抖音 Cookie，请重新点「连接」验证登录流程`);
    } else {
        ElMessage.warning(`已清除 ${result.removed} 条，仍有 ${result.remaining} 条残留 ${result.reason ?? ''}`);
    }
};

const onRefreshDouyinStatus = () => void refreshDouyinCookieStatus();
let douyinStatusTimer: ReturnType<typeof setInterval> | null = null;
onMounted(() => {
    void refreshDouyinCookieStatus();
    // 登录窗口由主进程抓到 Cookie 后自动关闭，这里定时同步登录态到界面
    douyinStatusTimer = setInterval(() => void refreshDouyinCookieStatus(), 5000);
});
onUnmounted(() => {
    if (douyinStatusTimer) {
        clearInterval(douyinStatusTimer);
        douyinStatusTimer = null;
    }
});
</script>

<style scoped lang="less">
div[Home] {
    .main {
        gap: var(--ui-space-4);
    }

    .left {
        display: flex;
        flex-direction: column;
        gap: var(--ui-space-4);
        min-width: 0;
    }

    .right {
        padding: 0;
        min-width: 0;

        .right-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: var(--ui-space-2);
            margin-bottom: var(--ui-space-2);

            .ui-section-title { margin: 0; }

            .tts-control {
                display: inline-flex;
                align-items: center;
                gap: 2px;
                margin-left: auto;
                padding: 2px 4px 2px var(--ui-space-3);
                border: 1px solid var(--ui-border);
                border-radius: var(--ui-radius-sm);
                background: var(--ui-surface-raised);
            }

            .tts-switch {
                display: inline-flex;
                align-items: center;
                gap: var(--ui-space-2);
                font-size: var(--ui-font-sm);
                color: var(--ui-text-secondary);
                white-space: nowrap;
            }

            .tts-settings-btn {
                flex-shrink: 0;
                width: 22px;
                height: 22px;
                margin: 0;
                padding: 0;
                border: none;
                background: var(--ui-border);
                color: var(--ui-text-secondary);

                &:hover { background: var(--ui-border-strong); }

                :deep(.el-icon) { font-size: 13px; }
            }
        }
    }
}

.field-label {
    display: block;
    font-size: var(--ui-font-xs);
    color: var(--ui-text-secondary);
    margin-bottom: var(--ui-space-2);
}

.douyin-status {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    margin-top: var(--ui-space-3);
    padding: var(--ui-space-2) var(--ui-space-3);
    background: var(--ui-surface-raised);
    border-radius: var(--ui-radius-sm);
    font-size: var(--ui-font-sm);

    &__dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex-shrink: 0;

        &.is-on { background: var(--ui-success, #3ddc84); }
        &.is-off { background: var(--ui-text-muted, #7c8794); }
    }

    &__label {
        flex: 1 1 auto;
        min-width: 0;
        color: var(--ui-text);
    }
}

.room-row {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    flex-wrap: wrap;

    :deep(.el-input) { flex: 1 1 180px; min-width: 140px; }
    :deep(.el-button) { flex-shrink: 0; }
}

.ui-hint {
    margin: var(--ui-space-2) 0 0;
}

.ui-notice {
    margin-top: var(--ui-space-3);
    flex-direction: column;
    align-items: flex-start;

    .ui-toolbar { margin-top: var(--ui-space-2); }
}

.room-profile {
    display: flex;
    align-items: center;
    gap: var(--ui-space-3);
    padding-bottom: var(--ui-space-4);
    border-bottom: 1px solid var(--ui-border);

    img {
        width: 48px;
        height: 48px;
        border-radius: 50%;
        object-fit: cover;
        border: 1px solid var(--ui-border-strong);
    }

    .room-name {
        font-size: var(--ui-font-md);
        font-weight: 600;
        color: var(--ui-text);
    }
}

.metric-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--ui-space-3);
    margin-top: var(--ui-space-4);
}

.metric {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-1);
    padding: var(--ui-space-3);
    background: var(--ui-surface-raised);
    border: 1px solid var(--ui-border);
    border-radius: var(--ui-radius-sm);

    &__label {
        font-size: var(--ui-font-xs);
        color: var(--ui-text-muted);
    }

    &__value {
        font-size: var(--ui-font-lg);
    }
}

.tts-settings {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-4);

    .tts-settings-group + .tts-settings-group {
        padding-top: var(--ui-space-3);
        border-top: 1px solid var(--ui-border);
    }

    .tts-settings-title {
        margin-bottom: var(--ui-space-2);
        font-size: var(--ui-font-sm);
        font-weight: 600;
        color: var(--ui-text);
    }

    .tts-settings-row {
        display: flex;
        align-items: center;
        gap: var(--ui-space-2);
        min-height: 32px;

        & + .tts-settings-row { margin-top: var(--ui-space-1); }
    }

    .tts-settings-label {
        flex: 0 0 60px;
        font-size: var(--ui-font-xs);
        color: var(--ui-text-secondary);
    }

    .tts-settings-select { flex: 1 1 auto; min-width: 0; }

    .tts-settings-slider {
        flex: 1 1 auto;
        min-width: 0;
        margin: 0;
    }

    .tts-settings-value {
        flex: 0 0 44px;
        text-align: right;
        font-size: var(--ui-font-xs);
        color: var(--ui-text-secondary);
        font-variant-numeric: tabular-nums;
    }
}

@media (max-width: 1024px) {
    div[Home] .main { flex-direction: column; }
    .metric-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 640px) {
    .metric-grid { grid-template-columns: 1fr; }
}
</style>
