<template>
    <div class="r-box" 
        @mouseenter="handleIgnoreMouse(true)"
        @mouseleave="handleIgnoreMouse(false)">
        <div class="mess-box">
            <div class="mess-h">
                <div class="mess-h-tool">
                    <span class="mess-h-tool-item mess-h-r" v-if="broadcastRoomMessage.connectCode === 400"></span>
                    <span class="mess-h-tool-item mess-h-y" v-if="broadcastRoomMessage.connectCode === 100"></span>
                    <span class="mess-h-tool-item mess-h-g" v-if="broadcastRoomMessage.connectCode === 200"></span>
                </div>
                <div class="mess-h-t audience-title">
                    <span>观众</span>
                    <span class="audience-count">{{ broadcastRoomMessage.memberCount }} 人</span>
                </div>
            </div>
            <div class="message-box-content selectable">
                <div v-for="item in livePlayers.playerList" class="message-content-item row ai-c">
                    <img :src="item.user.avatar_thumb.url_list[0]" alt="" class="audience-avatar">
                    <span class="nickname fs-0">{{ item.user.nickname }}</span>
                    <img v-for="img in item.user.badge_image_list_v2.filter(p => p.image_type != 7)" 
                        :src="img.url_list[0]" alt="" class="badge-img">
                </div>
            </div>
        </div>
        <div class="mess-box">
            <div class="mess-h">
                <div class="mess-h-tool">
                    <span class="mess-h-tool-item mess-h-r" v-if="broadcastRoomMessage.connectCode === 400"></span>
                    <span class="mess-h-tool-item mess-h-y" v-if="broadcastRoomMessage.connectCode === 100"></span>
                    <span class="mess-h-tool-item mess-h-g" v-if="broadcastRoomMessage.connectCode === 200"></span>
                </div>
                <div class="mess-h-t">礼物消息</div>
            </div>
            <div class="message-box-content selectable">
                <div v-for="item in broadcastRoomMessage.giftList" class="message-content-item">
                    <span class="nickname fs-0">[{{ item.nickname }}]：</span>
                    <span class="gift ">
                        <span v-if="getChatType(item.type) === 0" :class="{
                            in: item.type === 'member',
                            text: item.type === 'chat',
                        }">{{ item.content }}</span>
                        <span v-if="getChatType(item.type) == 1" class=" gift-text">
                            <span class="desc">送出了:{{ item.gift.name }}</span>
                            <img :src="item?.gift?.url" alt="gift" class="gift-image" />
                            <span class="num">× {{ item?.gift?.count }}</span>
                        </span>
                    </span>
                </div>
            </div>
        </div>
        <div class="mess-box">
            <div class="mess-h">
                <div class="mess-h-tool">
                    <span class="mess-h-tool-item mess-h-r" v-if="broadcastRoomMessage.connectCode === 400"></span>
                    <span class="mess-h-tool-item mess-h-y" v-if="broadcastRoomMessage.connectCode === 100"></span>
                    <span class="mess-h-tool-item mess-h-g" v-if="broadcastRoomMessage.connectCode === 200"></span>
                </div>
                <div class="mess-h-t">弹幕消息</div>
            </div>
            <div class="message-box-content selectable">
                <div class="message-content-item" v-if="livePlayers.currentActivePlayer.nickname" style="border-bottom: 1px dashed #eee;">
                    <span class="nickname fs-0">[{{ livePlayers.currentActivePlayer.nickname }}]：</span>
                    <span class="gift ">
                        <span class="chat">{{ livePlayers.currentActivePlayer.content }}</span>
                    </span>
                </div>
                <div v-for="item in broadcastRoomMessage.chatList" class="message-content-item">
                    <span class="nickname fs-0">[{{ item.nickname }}]：</span>
                    <span class="gift ">
                        <span v-if="getChatType(item.type) === 0" :class="{
                            in: item.type === 'member',
                            text: item.type === 'chat',
                        }">{{ item.content }}</span>
                        <span v-if="getChatType(item.type) == 1" class=" gift-text">
                            <span class="desc">送出了:{{ item.gift.name }}</span>
                            <img :src="item?.gift?.url" alt="gift" class="gift-image" />
                            <span class="num">× {{ item?.gift?.count }}</span>
                        </span>
                    </span>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { useLivePlayers } from '../../../store/livePlayers'
import { useBroadcastRoomMessage } from '../../../store/broadcastRoomMessage'
import { useSettingsHikeStore } from '../../../store/settingsHike'
import { useRoute } from 'vue-router';
import { computed } from 'vue';
const broadcastRoomMessage = useBroadcastRoomMessage()
const route = useRoute()
const channel = new BroadcastChannel('windowSync');
const livePlayers = useLivePlayers()
channel.addEventListener('message', (event) => {
    if (event.data.type === 'update-room-message') {
        broadcastRoomMessage.$patch(JSON.parse(event.data.data.state))
        // Object.assign(broadcastRoomMessage.$state,  JSON.parse(event.data.data.state))
    }
});

channel.addEventListener('message', (event) => {
    if (event.data.type === 'update-live-players') {
        livePlayers.$patch(JSON.parse(event.data.data.state))
        // Object.assign(broadcastRoomMessage.$state,  JSON.parse(event.data.data.state))
    }
});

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
/**
* 获取信息类型
* @param type
*/
function getChatType(type: string): number {
let f = 0;
switch (type) {
    case 'member':
        f = 0;
        break;
    case 'chat':
        f = 0;
        break;
    case 'gift':
        f = 1;
        break;
}
return f;
}

</script>

<style lang="less" scoped>
@import '../../../assets/styles/messageBox.less';

.audience-title {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;

    .audience-count {
        font-size: 12px;
        font-weight: normal;
        color: #cfd3cf;
    }
}
</style>
