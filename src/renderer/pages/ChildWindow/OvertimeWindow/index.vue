<template>
    <div TriggerWindow
        :style="{ zoom: fontScale }"
        @mouseenter="handleIgnoreMouse(true)"
        @mouseleave="handleIgnoreMouse(false)">
        <table>
            <thead>
                <tr>
                </tr>
            </thead>
            <tbody>
                <template v-if="timeTriggers?.length">
                    <div class="col jc-c ai-c" style="font-size: 24px;">
                        <div>剩余加班时间</div>
                        <div>{{ formatResetTime(miteInteractionStore.resetTime) }}</div>
                    </div>
                    <div class="row fw-w work-add-box">
                        <div v-for="triggerItem in timeTriggers" class="trigger-item work fs-0 row ai-c">
                            <div class="row ai-c flex1">
                                <div class="gift-image">
                                    <img :src="getGiftInfo(triggerItem.keywords)?.imgUrl" alt=""  >
                                </div>
                                <div class="flex1">
                                    <div class="gift-name">{{getGiftInfo(triggerItem.keywords)?.name}}</div>
                                    <div>{{ getGiftAction(triggerItem) }}</div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="time-message-box col">
                        <div v-for="(message, index) in recentMessages" :key="index" class="time-message-item row ai-c">
                            <img v-if="message.imgUrl" class="message-gift-icon" :src="message.imgUrl" alt="" />
                            <span class="message-count">×{{ message.giftCount }}</span>
                            <span class="message-id" :title="message.nickname">{{ message.nickname }}</span>
                            <span class="message-change" :class="message.positive ? 'is-add' : 'is-cut'">
                                {{ message.changeText }}
                            </span>
                            <span class="message-time">{{ message.time }}</span>
                        </div>
                    </div>
                </template>
            </tbody>
        </table>
    </div>
</template>
<script setup lang="ts">
import { useRoute } from 'vue-router';
import { useMITEInteractionStore } from '../../../store/miteInteraction';
import { useSettingsHikeStore } from '../../../store/settingsHike';
import { timeUnitOptions, formatResetTime } from '../../../utils';
import { TriggerType } from '../../../typings/types';
import { computed } from 'vue';

const route = useRoute()
const miteInteractionStore = useMITEInteractionStore()
const current = computed(() => miteInteractionStore.getCurrentGameActions())

const channel = new BroadcastChannel('windowSync');
channel.addEventListener('message', (event) => {
    if (event.data.type === 'update-trigger-message') {
        Object.assign(miteInteractionStore.$state,  JSON.parse(event.data.data.state))
    }
});

const getGiftInfo = (keywords: string) => {
    let target =  miteInteractionStore.giftOptions.find(e => e.name == keywords)
    if(target) {
        return target
    }
}
const timeTriggers = computed(()  => {
    return current.value?.actions.filter(e => e.type == TriggerType.TIME)
})
// 仅取最近 3 条，用 slice 避免渲染时修改原数组；兼容历史字符串数据
const recentMessages = computed(() => {
    return miteInteractionStore.workTimeMessageList.slice(0, 3).map((item: any) => {
        const msg = (item && typeof item === 'object')
            ? item
            : { time: '', nickname: String(item ?? ''), giftName: '', giftCount: 0, positive: true, changeText: '' };
        return { ...msg, imgUrl: getGiftInfo(msg.giftName)?.imgUrl };
    });
})
const getGiftAction = (triggerItem: any) => {   
    if(triggerItem.timeIsRandom){
        return `${triggerItem.timeRandomMin}S~${triggerItem.timeRandomMax}S`
    }
    return (triggerItem.timeValue > 0 ? '+' : '') + triggerItem.timeValue + timeUnitOptions.find(e => e.value == triggerItem.timeUnit)?.label
}
const settingsHikeStore = useSettingsHikeStore()
const settingStore = settingsHikeStore.getCurrentPathSetting(route)
const fontScale = computed(() => settingStore?.fontScale ?? 1)
const handleIgnoreMouse = (flag: boolean) => {
    if (flag) {
        if (settingStore.onTop) {
            window.electronAPI.setIgnoreMouseEvent(true, { forward: true }, route.path);
        } else {
            window.electronAPI.setIgnoreMouseEvent(false, { forward: true }, route.path);
        }
    } else {
        window.electronAPI.setIgnoreMouseEvent(false, { forward: true }, route.path);
    }
};
</script>
<style lang="less">
div[TriggerWindow]{
    .time-message-box{
        padding: 5px;
        border-radius: 5px;
        border: 1px solid rgba(255,255,255,0.1);
        gap: 6px;
        max-height: 150px;
        overflow-y: auto;

        .time-message-item{
            box-sizing: border-box;
            width: 100%;
            padding: 4px 8px;
            border-radius: 5px;
            background: rgba(255,255,255,0.06);
            font-size: 12px;
            line-height: 1.5;
            gap: 6px;

            .message-gift-icon{
                width: 22px;
                height: 22px;
                flex-shrink: 0;
                object-fit: contain;
            }
            .message-count{
                flex-shrink: 0;
                color: #fff;
            }
            .message-id{
                flex: 1;
                min-width: 0;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                color: #cfd3cf;
                font-weight: bold;
            }
            .message-change{
                flex-shrink: 0;
                font-weight: bold;
                &.is-add{ color: rgb(12, 225, 12); }
                &.is-cut{ color: #fb625f; }
            }
            .message-time{
                flex-shrink: 0;
                color: rgba(255,255,255,0.45);
                font-size: 11px;
            }
        }
    }
    table{
        width: 100%;
    }
    .trigger-item{
        margin: 5px 0;
        font-size: 20px;
    }
    .gift-image{
        img{
            height: 40px;
            width: 40px;
        }
    }
    .work-add-box{
        width: 100%;
        .work{
            box-sizing: border-box;
            padding: 0 10px;
            width: 50%;
            
            .gift-name{
                width: 100%;
                border-bottom: 1px solid #eee;
            }
        }
    }

    th,td{
        flex-shrink: 0;
        flex: 1;
        text-align: center;
        
        &.gift-name{
            color: yellow;
        }
        &.action-name{
            color: rgb(12, 225, 12);
        }
        &.player-name{
            flex: 0.5;
            color: aqua;
        }
    }
}
</style>
