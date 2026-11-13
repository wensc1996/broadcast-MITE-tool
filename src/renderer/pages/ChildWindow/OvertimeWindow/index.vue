<template>
    <div TriggerWindow
        @mouseenter="handleIgnoreMouse(true)"
        @mouseleave="handleIgnoreMouse(false)">
        <table>
            <thead>
                <tr>
                </tr>
            </thead>
            <tbody>
                <template v-if="timeTriggers?.length">
                    <div class="row ai-c jc-sb drag">
                        <span class="fs-0 no-drag" @click="minimize" style="cursor: pointer;"  @mouseenter="handleIgnoreMouse(false)">加班</span>
                        <div class="row ai-c  no-drag" v-if="!isMinimize">
                            <el-switch v-model="isShowTimeTriggers"></el-switch>
                        </div>
                    </div>
                    
                    <template v-if="!isShowTimeTriggers">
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
                        <div class="time-message-box col jc-c">
                            <div v-for="message in miteInteractionStore.workTimeMessageList.splice(0, 3)">
                                {{ message }}
                            </div>
                        </div>
                    </template>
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
import { computed, inject, ref } from 'vue';

const route = useRoute()
const miteInteractionStore = useMITEInteractionStore()
let current = miteInteractionStore.getCurrentGameActions()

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
    return current?.actions.filter(e => e.type == TriggerType.TIME)
})
const  isShowTimeTriggers = ref(false)
const getGiftAction = (triggerItem: any) => {   
    if(triggerItem.timeIsRandom){
        return `${triggerItem.timeRandomMin}S~${triggerItem.timeRandomMax}S`
    }
    return (triggerItem.timeValue > 0 ? '+' : '') + triggerItem.timeValue + timeUnitOptions.find(e => e.value == triggerItem.timeUnit)?.label
}
const settingsHikeStore = useSettingsHikeStore()
const settingStore = settingsHikeStore.getCurrentPathSetting(route)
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
const  toggleTitle = inject<Function>('toggleTitle')
const isMinimize = ref(false)
const minimize = () => {
    isMinimize.value = !isMinimize.value
    toggleTitle && toggleTitle()
}
</script>
<style lang="less">
div[TriggerWindow]{
    .time-message-box{
        height: 80px;
        padding: 5px;
        border-radius: 5px;
        border: 1px solid rgba(255,255,255,0.1);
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
