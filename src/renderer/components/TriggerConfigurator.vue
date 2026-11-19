<template>
    <section class="ui-panel">
        <div class="ui-page-header">
            <h2 class="ui-section-title">触发规则（{{ triggers.length }}）</h2>
            <el-button type="primary" @click="addDomain">新增触发器</el-button>
        </div>

        <div v-if="!triggers.length" class="ui-empty">
            <span>暂无触发规则</span>
            <span>{{ isGame ? '点击「新增触发器」配置第一条游戏触发' : '点击「新增触发器」配置第一条加班规则' }}</span>
        </div>

        <el-form v-else :model="formModel" ref="formRef" class="trigger-form">
            <div class="trigger-list">
                <article class="trigger-card" v-for="(trigger, index) in triggers" :key="trigger.key">
                    <div class="trigger-card__head">
                        <span class="trigger-card__title">触发器 {{ index + 1 }}</span>
                        <el-button type="danger" size="small" plain aria-label="删除该触发器"
                            @click="removeDomain(trigger)">删除</el-button>
                    </div>

                    <el-form-item v-if="isGame" label="接收玩家" :prop="'t_' + trigger.key + '_p'" :rules="makeRules(trigger)">
                        <el-input v-model="trigger.playerNameTemp"
                            :disabled="isGame && trigger.action == 'random'" class="suffix-button"
                            @blur="confirmGiftPlayerName(trigger)" placeholder="@a 表示全部玩家"
                            aria-label="接收玩家名称" />
                    </el-form-item>

                    <el-form-item label="触发条件" :prop="'t_' + trigger.key + '_v'" :rules="makeRules(trigger)">
                        <div class="trigger-card__body col flex1">
                            <div class="row ai-c flex1 condition-row">
                                <el-select-v2 v-model="trigger.keywords" placeholder="礼物关键字" filterable
                                    :options="miteInteractionStore.giftOptions"
                                    :props="{ label: 'name', value: 'name' }" aria-label="礼物关键字">
                                    <template #default="{ item }">
                                        <span>{{ item.name }} · {{ item.diamond_count }}钻</span>
                                    </template>
                                </el-select-v2>
                            </div>

                            <div class="row ai-c flex1 condition-row">
                                <template v-if="isGame">
                                    <el-select v-model="trigger.action" placeholder="执行动作"
                                        @change="handleRandom(trigger)" aria-label="执行动作">
                                        <el-option v-for="item in miteInteractionStore.getCurrentActionOptions()"
                                            :key="item.value" :label="item.label" :value="item.value" />
                                    </el-select>
                                </template>
                                <template v-else>
                                    <div class="row ai-c">
                                        <span class="fs-0">盲盒</span>
                                        <el-tooltip :content="trigger.timeIsRandom
                                            ? '当前：盲盒开启，每次命中在设定区间内随机加时'
                                            : '当前：盲盒关闭，按固定时长加时'" placement="top">
                                            <el-switch v-model="trigger.timeIsRandom" aria-label="盲盒模式" />
                                        </el-tooltip>
                                    </div>
                                    <div class="flex1 row ai-c" v-if="!trigger.timeIsRandom">
                                        <el-input-number v-model="trigger.timeValue" :step="1" step-strictly
                                            class="flex1" aria-label="时间数值" />
                                        <el-select v-model="trigger.timeUnit" placeholder="单位" style="width: 88px;"
                                            aria-label="时间单位">
                                            <el-option v-for="item in timeUnitOptions" :disabled="item.disabled"
                                                :key="item.value" :label="item.label" :value="item.value" />
                                        </el-select>
                                    </div>
                                    <div class="flex1 row ai-c" v-else>
                                        <span class="fs-0">极端模式</span>
                                        <el-tooltip :content="trigger.timeForceRandom
                                            ? '当前：极端模式开启，整单只随机一次再乘以礼物数量，波动更大'
                                            : '当前：极端模式关闭，每个礼物分别随机再累加，波动较小'" placement="top">
                                            <el-switch v-model="trigger.timeForceRandom" aria-label="极端模式" />
                                        </el-tooltip>
                                        <el-input-number v-model="trigger.timeRandomMin" :step="1" step-strictly
                                            class="flex1" aria-label="最小秒数" />
                                        <span class="unit">秒</span>
                                        <el-input-number v-model="trigger.timeRandomMax" :step="1" step-strictly
                                            class="flex1" aria-label="最大秒数" />
                                        <span class="unit">秒</span>
                                    </div>
                                </template>
                            </div>

                            <div class="test-row row ai-c">
                                <el-input v-model="trigger.count" placeholder="测试次数" aria-label="测试次数" />
                                <el-button type="warning" plain @click="handleSend(trigger)">测试</el-button>
                                <span class="ui-hint">测试消息走完整触发链路</span>
                            </div>
                        </div>
                    </el-form-item>
                </article>
            </div>
        </el-form>
    </section>
</template>

<script setup lang="ts">
import { ElMessage, ElMessageBox, type FormInstance } from 'element-plus';
import { computed, reactive, ref } from 'vue';
import { timeUnitOptions } from '../utils/index';
import { useMITEInteractionStore } from '../store/miteInteraction';
import { TimeUnit, TriggerType } from '../typings/types';
import { sendTestMessage } from '../services/liveService';

const props = defineProps<{ mode: 'game' | 'overtime' }>();
const isGame = computed(() => props.mode === 'game');
const type = computed(() => (isGame.value ? TriggerType.GAME : TriggerType.TIME));

const miteInteractionStore = useMITEInteractionStore();
const formRef = ref<FormInstance>();
const formModel = reactive({});

const getActions = () => miteInteractionStore.getCurrentGameActions()?.actions ?? [];
const triggers = computed(() => getActions().filter((a: any) => a.type === type.value));

/** 测试消息走常驻服务的同一条消息总线，与真实礼物完全同链路 */
const handleSend = (trigger: any) => {
    if (!trigger.count) {
        ElMessage.warning('请先填写测试次数');
        return;
    }
    const base = {
        id: 1,
        type: 'gift',
        content: '测试',
        nickname: '测试',
        memberCount: 1,
        likeCount: 1,
        followCount: 1,
        totalUserCount: 1,
        rank: [] as any[],
    };
    sendTestMessage({
        ...base,
        gift: { count: trigger.count, name: trigger.keywords, url: '', desc: '', repeatEnd: 0 },
    } as any);
    sendTestMessage({
        ...base,
        gift: { count: trigger.count, name: trigger.keywords, url: '', desc: '', repeatEnd: 1 },
    } as any);
    ElMessage.success(`已发送 ${trigger.count} 次测试礼物`);
};

const handleRandom = (trigger: any) => {
    if (trigger.action == 'random') {
        trigger.playerNameTemp = '@a';
        trigger.playerName = '@a';
    }
};

const removeDomain = async (item: any) => {
    try {
        await ElMessageBox.confirm('删除后该触发规则会立即失效，是否确认？', '删除触发器', {
            confirmButtonText: '删除',
            cancelButtonText: '取消',
            type: 'warning',
        });
    } catch (e) {
        return;
    }
    const list = getActions();
    const index = list.indexOf(item);
    if (index !== -1) list.splice(index, 1);
    ElMessage.success('已删除');
};

const addDomain = () => {
    const isOvertime = !isGame.value;
    getActions().push({
        type: type.value,
        key: Date.now() + String(Math.round(Math.random() * 10000)),
        sourceType: 'gift',
        keywords: '',
        action: '',
        playerNameTemp: isOvertime ? '@a' : miteInteractionStore.playerNameConfirm,
        playerName: isOvertime ? '@a' : miteInteractionStore.playerNameConfirm,
        timeValue: 0,
        timeIsRandom: false,
        timeRandomMin: 0,
        timeRandomMax: 0,
        timeForceRandom: true,
        timeUnit: TimeUnit.SECONDS,
        count: 1,
    });
};

const makeRules = (trigger: any) => ({
    required: true,
    trigger: 'change' as const,
    validator: (_rule: any, _value: any, callback: any) => validatePass(trigger, callback),
});

const validatePass = (trigger: any, callback: any) => {
    if (trigger.type === TriggerType.GAME && trigger.action === '') {
        return callback(new Error('请选择操作'));
    }
    if (trigger.sourceType === '') return callback(new Error('请选择来源类别'));
    if (trigger.keywords === '') return callback(new Error('请输入关键字'));
    if (isGame.value && trigger.playerNameTemp === '') return callback(new Error('请输入接收玩家名称'));
    callback();
};

const confirmGiftPlayerName = (trigger: any) => {
    if (trigger.playerName != trigger.playerNameTemp) {
        trigger.playerName = trigger.playerNameTemp;
        ElMessage.success('修改成功');
    }
};
</script>

<style scoped lang="less">
.trigger-form {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-4);
}

.trigger-list {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-3);
}

.trigger-card {
    background: var(--ui-surface-raised);
    border: 1px solid var(--ui-border);
    border-radius: var(--ui-radius-sm);
    padding: var(--ui-space-3) var(--ui-space-4);
    transition: border-color var(--ui-transition);

    &:hover { border-color: var(--ui-border-strong); }

    &__head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-bottom: var(--ui-space-2);
        margin-bottom: var(--ui-space-2);
        border-bottom: 1px solid var(--ui-border);
    }

    &__title {
        font-size: var(--ui-font-sm);
        font-weight: 600;
        color: var(--ui-text);
    }

    &__body { gap: var(--ui-space-2); }
}

.condition-row {
    gap: var(--ui-space-2);
    flex-wrap: wrap;

    :deep(.el-select),
    :deep(.el-select-v2) { flex: 1 1 160px; min-width: 140px; }
}

.test-row {
    gap: var(--ui-space-2);
    padding-top: var(--ui-space-2);
    border-top: 1px dashed var(--ui-border);

    :deep(.el-input) { max-width: 160px; }
    .ui-hint { margin: 0; }
}

.unit {
    font-size: var(--ui-font-xs);
    color: var(--ui-text-muted);
    margin: 0 var(--ui-space-1);
}

:deep(.el-form-item) { margin-bottom: var(--ui-space-3); }
:deep(.el-form-item:last-child) { margin-bottom: 0; }
</style>
