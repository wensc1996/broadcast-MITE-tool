    <template>
        <div class="r-box" v-show="!broadcastRoomMessage.isOpenChatListWindow">
            <div class="mess-box">
                <div class="mess-h">
                    <div class="mess-h-tool">
                        <span class="mess-h-tool-item mess-h-r"></span>
                        <span class="mess-h-tool-item mess-h-y"></span>
                        <span class="mess-h-tool-item mess-h-g"></span>
                    </div>
                    <div class="mess-h-t">观众</div>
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
                        <span class="mess-h-tool-item mess-h-r"></span>
                        <span class="mess-h-tool-item mess-h-y"></span>
                        <span class="mess-h-tool-item mess-h-g"></span>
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
                        <span class="mess-h-tool-item mess-h-r"></span>
                        <span class="mess-h-tool-item mess-h-y"></span>
                        <span class="mess-h-tool-item mess-h-g"></span>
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
import { he } from 'element-plus/es/locale';
import { useBroadcastRoomMessage } from '../../store/broadcastRoomMessage'
import { useLivePlayers } from '../../store/livePlayers'
import { reactive } from 'vue';
const broadcastRoomMessage = useBroadcastRoomMessage()


const livePlayers = useLivePlayers()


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
@import '../../assets/styles/messageBox.less';
</style>
