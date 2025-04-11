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
                <div class="mess-h-t">观众</div>
            </div>
            <div class="message-box-content selectable">
                <div v-for="item in livePlayers.playerList" class="message-content-item row ai-c">
                    <img :src="item.user.avatar_thumb.url_list[0]" alt="" height="32" style="border-radius: 50%;margin-right: 5px;">
                    <span class="nickname fs-0">{{ item.user.nickname }}</span>
                    <img v-for="img in item.user.badge_image_list_v2.filter(p => p.image_type != 7)" 
                        :src="img.url_list[0]" alt="" :height="14" style="margin:0 2px;">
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
.r-box {
color: #fff;
display: flex;
flex-direction: column;
align-items: center;

.mess-box {
    width: 100%;
}
}

.mess-h {
user-select: none;
display: flex;
align-items: center;
justify-content: center;
flex-shrink: 0;
width: 100%;
height: 36px;
background-color: #fff;
position: relative;
box-shadow: 0px 1px 0px 0px #e6e6e6, 0 3px 6px 0px rgba(255, 255, 255, 0.3);

.mess-h-tool {
    display: flex;
    position: absolute;
    top: 50%;
    left: 0;
    transform: translateY(-50%);
    margin-left: 12px;

    .mess-h-tool-item {
        display: inline-block;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        border: 1px solid #ccc;
        margin: 0 5px;
    }

    .mess-h-r {
        background-color: #fb625f;
    }

    .mess-h-y {
        background-color: #ffbe40;
    }

    .mess-h-g {
        background-color: #30cd46;
    }
}

.mess-h-t {
    color: #7a7b78;
    font-weight: bold;
}
}

.message-box-content {
height: 200px;
overflow-y: auto;

.message-content-item {
    padding: 5px 0;

    .nickname {
        color: red;
    }

    .gift-text {
        color: #ffbe40;
        word-break: break-all;
    }

    .gift-image {
        height: 24px;
        width: 24px;
        transform: translateY(5px);
    }

    .gift {
        word-wrap: break-word;
    }
}
}
</style>
