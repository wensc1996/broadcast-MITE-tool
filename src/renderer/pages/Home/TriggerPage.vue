<template>
    <div TriggerPage class="ui-page">
        <header class="ui-page-header">
            <div>
                <h1 class="ui-page-title">游戏触发</h1>
                <p class="ui-page-subtitle">配置「直播间消息 → 游戏动作」的映射，消息到达时由常驻服务实时触发</p>
            </div>
            <el-button size="small" plain @click="openGameTriggerWindow">
                {{ miteInteractionStore.isOpenTriggerWindow ? '关闭' : '开启' }}游戏独立窗口
            </el-button>
        </header>

        <el-form ref="formRef" :model="miteInteractionStore" label-width="auto" class="trigger-form">
            <section class="ui-panel">
                <h2 class="ui-section-title">基础配置</h2>
                <div class="form-grid">
                    <el-form-item label="游戏推送地址" prop="pushWS" :rules="{
                        required: true, trigger: 'change', message: '请输入游戏推送地址',
                    }">
                        <div class="push-row row ai-c">
                            <el-input v-model="miteInteractionStore.pushWS" type="password"
                                placeholder="ws://127.0.0.1:8081" show-password aria-label="游戏推送地址" />
                            <el-button type="primary" @click="connectToGame"
                                :loading="miteInteractionStore.pushWSStatus == CONNECT_STATUS.LOADING"
                                :disabled="miteInteractionStore.pushWSStatus == CONNECT_STATUS.OPEN">连接</el-button>
                        </div>
                    </el-form-item>

                    <el-form-item label="消息推送">
                        <div class="row ai-c">
                            <el-switch v-model="miteInteractionStore.isPushMessageToGame" size="large"
                                active-text="开启" inactive-text="关闭" aria-label="消息推送开关" />
                            <span class="ui-status push-status" :class="pushStatusInfo.cls">{{ pushStatusInfo.text }}</span>
                        </div>
                    </el-form-item>

                    <el-form-item label="推送玩家名称" prop="playerName" :rules="{
                        required: true, trigger: 'blur', message: '请输入推送玩家名称',
                    }">
                        <el-input v-model="miteInteractionStore.playerName" class="suffix-button"
                            @blur="confirmPlayerName" aria-label="推送玩家名称" />
                        <p class="ui-hint">@a 表示全部玩家；wensc,lucy 表示指定玩家；@a-wensc,lucy 表示排除指定玩家</p>
                    </el-form-item>

                    <el-form-item label="MITE 版本" prop="currentGameType" class="version-form-item" :rules="{
                        required: true, trigger: 'change', message: '请选择 MITE 版本',
                    }">
                        <el-select placeholder="请选择版本" v-model="miteInteractionStore.currentGameType"
                            class="suffix-button version-select" aria-label="MITE 版本">
                            <el-option v-for="item in gameTypeOptions" :key="item.value" :label="item.label"
                                :value="item.value" />
                        </el-select>
                    </el-form-item>
                </div>
            </section>
        </el-form>

        <TriggerConfigurator mode="game" />
    </div>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus';
import { computed, ref } from 'vue';
import { gameTypeOptions, CONNECT_STATUS } from '../../utils/index';
import { useMITEInteractionStore } from '../../store/miteInteraction';
import { connectToGame, openChildWindowWithSavedSize } from '../../services/liveService';
import TriggerConfigurator from '../../components/TriggerConfigurator.vue';

const miteInteractionStore = useMITEInteractionStore();
const formRef = ref();

const pushStatusInfo = computed(() => {
    switch (miteInteractionStore.pushWSStatus) {
        case CONNECT_STATUS.OPEN: return { text: '游戏端已连接', cls: 'is-success' };
        case CONNECT_STATUS.LOADING: return { text: '连接中…', cls: 'is-loading' };
        case CONNECT_STATUS.ERROR: return { text: '连接失败', cls: 'is-error' };
        default: return { text: '游戏端未连接', cls: 'is-idle' };
    }
});

const openGameTriggerWindow = () => {
    miteInteractionStore.isOpenTriggerWindow = !miteInteractionStore.isOpenTriggerWindow;
    if (miteInteractionStore.isOpenTriggerWindow) {
        openChildWindowWithSavedSize('/Child/GameTriggerWindow');
    } else {
        window.electronAPI.windowAction('close', '/Child/GameTriggerWindow');
    }
};

const confirmPlayerName = () => {
    if (miteInteractionStore.playerName != miteInteractionStore.playerNameConfirm) {
        miteInteractionStore.playerNameConfirm = miteInteractionStore.playerName;
        ElMessage.success('修改成功');
    }
};
</script>

<style scoped lang="less">
div[TriggerPage] {
    .ui-page-subtitle { margin: var(--ui-space-1) 0 0; }

    .trigger-form {
        display: flex;
        flex-direction: column;
        gap: var(--ui-space-4);
    }

    .form-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        align-items: start;
        gap: var(--ui-space-3) var(--ui-space-6);

        // MITE 版本：label 与下拉框保持同一行，避免被同行提示文字撑高后挤到下一行
        :deep(.version-form-item) {
            .el-form-item__content { flex-wrap: nowrap; min-width: 0; }
            .version-select { flex: 1; min-width: 0; width: 100%; }
        }
    }

    .push-row {
        width: 100%;
        gap: var(--ui-space-2);

        :deep(.el-input) { flex: 1; min-width: 0; }
        :deep(.el-button) { flex-shrink: 0; }
    }

    .ui-hint { margin: var(--ui-space-1) 0 0; }

    // 消息推送状态徽章：收紧上下 padding，避免该行 cell 过高
    .push-status { padding-top: 0; padding-bottom: 0; }

    :deep(.el-form-item) { margin-bottom: var(--ui-space-3); }
    :deep(.el-form-item:last-child) { margin-bottom: 0; }
}

@media (max-width: 1024px) {
    div[TriggerPage] .form-grid { grid-template-columns: 1fr; }
}
</style>
