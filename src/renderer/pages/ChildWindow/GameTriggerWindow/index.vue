<template>
    <div TriggerWindow 
        @mouseenter="handleIgnoreMouse(true)"
        @mouseleave="handleIgnoreMouse(false)">
        <table>
            <thead>
                <tr>
                    <th class="gift-image">礼物</th>
                    <th class="gift-name">名称</th>
                    <th class="action-name">执行</th>
                    <th class="player-name">玩家</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="triggerItem in current?.actions" class="trigger-item row ai-c jc-c">
                    <td class="gift-image row ai-c jc-c"><img :src="getGiftInfo(triggerItem.keywords)?.imgUrl" alt=""  ></td>
                    <td class="gift-name row ai-c jc-c"><span >{{getGiftInfo(triggerItem.keywords)?.name}}</span></td>
                    <td class="action-name row ai-c jc-c"><span >{{ getGiftAction(triggerItem.action) }}</span></td>
                    <td class="player-name row ai-c jc-c"><span >{{ triggerItem.playerName }}</span></td>
                </tr>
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
import { gameTypeOptions } from '../../../utils';

const route = useRoute()
const miteInteractionStore = useMITEInteractionStore()
let current = miteInteractionStore.getCurrentGameActions()
const getGiftInfo = (keywords: string) => {
    let target =  miteInteractionStore.giftOptions.find(e => e.name == keywords)
    if(target) {
        return target
    }
}
const getGiftAction = (action: string) => {
    let targetGame = gameTypeOptions.find(gameType => miteInteractionStore.currentGameType  == gameType.value)
    if(targetGame){
         let targetAction = targetGame.actions.find(actionItem => actionItem.value == action)
         if(targetAction){
            return targetAction.label
         }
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
    th,td{
        flex-shrink: 0;
        flex: 1;
        text-align: center;
        &.gift-image{
            flex: 0.5;
            img{
                height: 40px;
                width: 40px;
            }
        }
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