<template>
    <div OvertimePage class="ui-page">
        <header class="ui-page-header">
            <div>
                <h1 class="ui-page-title">加班计时</h1>
                <p class="ui-page-subtitle">命中时间类触发规则时自动累加，倒计时每秒递减</p>
            </div>
            <div class="ui-toolbar">
                <span class="ui-status" :class="liveState.isCounting ? 'is-success' : 'is-idle'" role="status">
                    {{ liveState.isCounting ? '计时中' : '已暂停' }}
                </span>
                <el-button size="small" plain @click="openOvertimeWindow">
                    {{ miteInteractionStore.isOpenOvertimeWindow ? '关闭' : '开启' }}独立窗口
                </el-button>
            </div>
        </header>

        <section class="ui-panel">
            <h2 class="ui-section-title">剩余时间</h2>
            <div class="time-display ui-metric" aria-live="polite">
                {{ formatResetTime(miteInteractionStore.resetTime) }}
            </div>
            <p class="ui-hint">可手动修正剩余秒数；计时进行中需先暂停再修改。</p>
            <div class="edit-row row ai-c">
                <label for="overtime-seconds">剩余秒数</label>
                <el-input id="overtime-seconds" v-model="miteInteractionStore.resetTime"
                    :disabled="liveState.isCounting" aria-label="剩余秒数" />
                <span class="fs-0 unit">秒</span>
            </div>
            <div class="ui-toolbar">
                <el-button type="primary" @click="startOvertime" :disabled="liveState.isCounting">开始加班</el-button>
                <el-button type="warning" plain @click="pauseOvertime" :disabled="!liveState.isCounting">暂停加班</el-button>
                <el-popconfirm title="是否确认清除剩余时间？" placement="top-start"
                    confirm-button-text="确定" cancel-button-text="取消" @confirm="resetOvertime">
                    <template #reference>
                        <el-button type="danger" plain>重置加班</el-button>
                    </template>
                </el-popconfirm>
            </div>
        </section>

        <TriggerConfigurator mode="overtime" />

        <section class="ui-panel">
            <h2 class="ui-section-title">变更记录</h2>
            <div v-if="!miteInteractionStore.workTimeMessageList.length" class="ui-empty">
                <span>暂无变更记录</span>
                <span>收到时间类礼物后会自动记录</span>
            </div>
            <ul v-else class="record-list">
                <li v-for="(message, index) in miteInteractionStore.workTimeMessageList" :key="index">
                    {{ formatRecord(message) }}
                </li>
            </ul>
        </section>
    </div>
</template>

<script setup lang="ts">
import { useMITEInteractionStore } from '../../store/miteInteraction';
import { formatResetTime } from '../../utils';
import TriggerConfigurator from '../../components/TriggerConfigurator.vue';
import {
  liveState,
  openChildWindowWithSavedSize,
  pauseOvertime,
  resetOvertime,
  startOvertime,
} from '../../services/liveService';

const miteInteractionStore = useMITEInteractionStore();

// 兼容历史字符串记录与新结构化记录
const formatRecord = (item: any): string => {
    if (!item || typeof item !== 'object') return String(item ?? '');
    const base = `${item.time ? item.time + ' ' : ''}[${item.nickname}]：${item.changeText ?? ''}`;
    return item.giftName ? `${base}（${item.giftName}×${item.giftCount}）` : base;
};

const openOvertimeWindow = () => {
  miteInteractionStore.isOpenOvertimeWindow = !miteInteractionStore.isOpenOvertimeWindow;
  if (miteInteractionStore.isOpenOvertimeWindow) {
    startOvertime();
    openChildWindowWithSavedSize('/Child/OvertimeWindow');
  } else {
    pauseOvertime();
    window.electronAPI.windowAction('close', '/Child/OvertimeWindow');
  }
};
</script>

<style scoped lang="less">
div[OvertimePage] {
    .ui-page-subtitle { margin: var(--ui-space-1) 0 0; }

    .time-display {
        font-size: var(--ui-font-xl);
        line-height: 1.3;
        padding: var(--ui-space-2) 0 var(--ui-space-1);
        color: var(--ui-primary);
    }

    .edit-row {
        gap: var(--ui-space-2);
        margin: var(--ui-space-4) 0;

        label {
            font-size: var(--ui-font-xs);
            color: var(--ui-text-secondary);
            white-space: nowrap;
        }

        :deep(.el-input) { max-width: 200px; }
    }

    .unit {
        font-size: var(--ui-font-xs);
        color: var(--ui-text-muted);
    }

    .record-list {
        list-style: none;
        margin: 0;
        padding: 0;
        max-height: 200px;
        overflow-y: auto;

        li {
            font-size: var(--ui-font-xs);
            color: var(--ui-text-secondary);
            padding: var(--ui-space-2) var(--ui-space-3);
            border-radius: var(--ui-radius-sm);
            background: var(--ui-surface-raised);

            & + li { margin-top: var(--ui-space-2); }
        }
    }
}

@media (max-width: 640px) {
    div[OvertimePage] .edit-row { flex-wrap: wrap; }
}
</style>
