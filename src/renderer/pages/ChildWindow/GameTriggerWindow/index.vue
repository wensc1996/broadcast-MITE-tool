<template>
    <div TriggerWindow
        @mouseenter="handleIgnoreMouse(true)"
        @mouseleave="handleIgnoreMouse(false)">
        <table>
            <thead>
                <tr>
                    <!-- <th class="gift-image">礼物</th> -->
                    <!-- <th class="gift-name">名称</th> -->
                    <!-- <th class="action-name">执行</th> -->
                    <!-- <th class="player-name">玩家</th> -->
                </tr>
            </thead>
            <tbody>
                <template v-if="gameTriggers?.length">
                    <div class="row ai-c jc-sb drag">
                        <span class="fs-0 no-drag" @click="minimize" style="cursor: pointer;"  @mouseenter="handleIgnoreMouse(false)">游戏</span>
                        <div class="row ai-c no-drag" v-if="!isMinimize">
                            <el-switch v-model="isShowGameTriggers"></el-switch>
                        </div>
                    </div>
                    <template v-if="!isShowGameTriggers">
                        <tr v-for="triggerItem in gameTriggers" class="trigger-item row ai-c jc-c">
                            <td class="gift-image row ai-c jc-c"><img :src="getGiftInfo(triggerItem.keywords)?.imgUrl" alt=""  ></td>
                            <!-- <td class="gift-name row ai-c jc-c"><span >{{getGiftInfo(triggerItem.keywords)?.name}}</span></td> -->
                            <td class="action-name row ai-c jc-c"><span >{{ getGiftAction(triggerItem) }}</span></td>
                            <td class="player-name row ai-c jc-c"><span >{{ triggerItem.playerName }}</span></td>
                        </tr>
                    </template>
                </template>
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
        <!-- <div v-for="triggerItem in current?.actions" class="row ai-c trigger-item">
            <img :src="getGiftInfo(triggerItem.keywords)?.imgUrl" alt=""  class="gift-image">
            -<span class="gift-name">{{getGiftInfo(triggerItem.keywords)?.name}}</span>
            -<span class="action-name">{{ getGiftAction(triggerItem.action) }}</span>
            -<span class="player-name">{{ triggerItem.playerName }}</span>
        </div> -->
    </div>
</template>
<script setup lang="ts">
import { useRoute } from 'vue-router';
import { useMITEInteractionStore } from '../../../store/miteInteraction';
import { useSettingsHikeStore } from '../../../store/settingsHike';
import { gameTypeOptions, timeUnitOptions, formatResetTime } from '../../../utils';
import { TriggerType } from '../../../typings/types';
import { computed, inject, ref, watch } from 'vue';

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
const gameTriggers = computed(()  => {
    return current?.actions.filter(e => e.type == TriggerType.GAME)
})
const timeTriggers = computed(()  => {
    return current?.actions.filter(e => e.type == TriggerType.TIME)
})
const  isShowGameTriggers = ref(false)
const  isShowTimeTriggers = ref(false)
const getGiftAction = (triggerItem: any) => {   
    if(triggerItem.type == TriggerType.GAME){
        let targetGame = gameTypeOptions.find(gameType => miteInteractionStore.currentGameType  == gameType.value)
        if(targetGame){
            let targetAction = targetGame.actions.find(actionItem => actionItem.value == triggerItem.action)
            if(targetAction){
                return targetAction.label
            }
        }
    } else {
        return triggerItem.timeIsRandom ? `${triggerItem.timeRandomMin}S~${triggerItem.timeRandomMax}S` : (triggerItem.timeValue > 0 ? '+' : '') +triggerItem.timeValue + timeUnitOptions.find(e => e.value == triggerItem.timeUnit)?.label
    }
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
// const channel = new BroadcastChannel('windowSync');
// channel.addEventListener('message', (event) => {
//     if (event.data.type === 'update-game-trigger') {
//         miteInteractionStore.$patch(JSON.parse(event.data.data.state))
//         // Object.assign(broadcastRoomMessage.$state,  JSON.parse(event.data.data.state))
//     }
// });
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
    tr{
        display: flex;
        flex-direction: row;
        flex: 1;
        align-items: center;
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