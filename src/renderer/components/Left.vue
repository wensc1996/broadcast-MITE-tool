<template>
    <div class="l-box">
        <div class="dy-form">
            <div v-show="!smallaer">
                <!-- <el-button @click="test">测试</el-button> -->
                <div class="dy-title">直播间信息</div>
                <div class="dy-room-box" :class="{
                    error: rnFlag,
                }">
                    <div class="dy-room-tag">房间号</div>
                    <input v-model="roomNum" type="text" class="dy-room-input" placeholder="请输入12位房间号"
                        @change="handleToSave" />
                    <el-button type="primary" @click="gotoConnect" :loading="connectCode == -100"
                        :disabled="connectCode == 200">连接</el-button>
                </div>
                <div class="dy-title row jc-sb ai-c">
                    <div>转发信息</div>
                    <el-switch v-model="isPushMessageToGame" @change="handleToSave" size="large" active-text="推送评论"
                        inactive-text="关闭推送" />
                </div>
                <div class="dy-room-box row">
                    <div class="dy-room-tag">ws地址</div>
                    <el-input v-model="relayWs" type="password" placeholder="ws://127.0.0.1:8081" show-password
                        @change="handleToSave" class="dy-room-input" />
                    <el-button type="primary" @click="relay" :loading="websocketStatus == 1"
                        :disabled="websocketStatus == 2">转发</el-button>
                </div>
            </div>

            <div class="dy-title row jc-sb">
                <div class="row ai-c">
                    <span style="margin-right:5px">弹幕信息</span>
                    <el-tooltip
                        class="box-item"
                        effect="dark"
                        content="当切换玩家名称时，输入不存在的玩家名称导致消息阻塞，后续消息无法正常呈现时可通过此去除阻塞的消息"
                        placement="top-start"
                    ><el-button size="small" type="warning" @click="pollMessage">剔除滞留消息</el-button></el-tooltip>
                </div>
                <span v-if="connectCode !== 100" class="state" :class="{
                    success: connectCode === 200,
                    fail: connectCode === 400,
                }">{{ connectCode === 200 ? "连接成功" : "连接失败" }}</span>
            </div>
            <div class="dy-room-info" v-if="connectCode !== 100 && !smallaer">
                <div class="title-box">
                    <img :src="roomAvatar" alt="头像" />
                    <span>{{ roomTitle }}</span>
                </div>
                <div class="info-item">
                    <span class="tit">主播粉丝数：</span>
                    <span class="text">{{ followCount }}</span>
                </div>
                <div class="info-item">
                    <span class="tit">累计观看人数：</span>
                    <span class="text">{{ totalUserCount }}</span>
                </div>
                <div class="info-item">
                    <span class="tit">在线观众数：</span>
                    <span class="text">{{ memberCount }}</span>
                </div>
                <div class="info-item">
                    <span class="tit">点赞数：</span>
                    <span class="text">{{ likeCount }}</span>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { DyClient, handleMessage } from '../utils/client';
import { getRoomInfoApi } from '../api/commonApi';
import { ref, inject, onMounted, type Ref } from 'vue';
import { encrypt } from '../utils/crypto';

const broadcastInfo = localStorage.getItem('broadcastInfo')

// 房间号
const roomNum = ref<string | null>(broadcastInfo ? JSON.parse(broadcastInfo).roomNum : '');

const relayWs = ref<string>(broadcastInfo ? JSON.parse(broadcastInfo).relayWs : 'ws://127.0.0.1:8081');
// 弹幕列表
const chatList = inject<Mess[]>('chatList');
// 点赞送礼榜
const rankList = inject<RankItem[]>('rankList');
// 折叠
const smallaer = inject<Boolean>('smallaer');

const triggerController = inject<TriggerController>('triggerController');

const isPushMessageToGame = ref(broadcastInfo ? JSON.parse(broadcastInfo).isPushMessageToGame : true)

const handleToSave = () => {
    localStorage.setItem('broadcastInfo', JSON.stringify({
        roomNum: roomNum.value,
        relayWs: relayWs.value,
        isPushMessageToGame: isPushMessageToGame.value
    }))
}

// 连接状态
const connectCode = ref<number>(100);
const roomAvatar = ref<string>('');
const roomTitle = ref<string | null>(null);

const isStopScroll = inject<Ref<boolean>>('isStopScroll');
const setIsStopScroll = inject<(value: boolean) => void>('setIsStopScroll');

const rnFlag = ref(false);
/**
 * 在线观众
 */
const memberCount = ref(0);
/**
 * 点赞数
 */
const likeCount = ref(0);
/**
 * 主播粉丝数
 */
const followCount = ref(0);
/**
 * 累计观看人数
 */
const totalUserCount = ref(0);

// 传送的socket
let relaySocket: any;
// 消息列表DOM
let messListDom: HTMLElement | null;

onMounted(() => {
    messListDom = document.getElementById('mess-list');
});

/**
 * 连接直播间
 */
function gotoConnect() {
    connectCode.value = -100;
    if (!roomNum.value) {
        rnFlag.value = true;
        return;
    }
    if (!/\d{8,12}/.test(roomNum.value)) {
        rnFlag.value = true;
        return;
    }
    rnFlag.value = false;
    let n = window.open(`https://live.douyin.com/${roomNum.value}`, '_blank');
    setTimeout(() => {
        n?.close();
        roomNum.value &&
            getRoomInfoApi(roomNum.value)
                .then((res: any) => {
                    // console.log(res);
                    roomAvatar.value = res.avatar;
                    roomTitle.value = res.roomTitle;
                    if (!res.roomId || !res.uniqueId) {
                        // 房间ID和uniqueID获取失败
                        connectCode.value = 400;
                        gotoConnect()
                    } else {
                        connection(res.roomId, res.uniqueId);
                    }
                })
                .catch((err: any) => {
                    console.error(err);
                });
    }, 2000);
}

const websocketStatus = ref(0);
let userInfoStr = localStorage.getItem('userInfo')
let userInfo = userInfoStr ? JSON.parse(userInfoStr): null
console.log(userInfo)

/**
 * 转发消息
 */
function relay() {
    websocketStatus.value = 1  // 连接中
    if (!relaySocket || relaySocket.readyState === WebSocket.CLOSED) {
        relaySocket = new WebSocket(relayWs.value);
        relaySocket.onclose = (event) => {
            websocketStatus.value = -1
            console.log('WebSocket 连接已关闭');
            relaySocket = undefined;
        };
        relaySocket.onerror = (event) => {
            websocketStatus.value = -2
            console.log('WebSocket 连接已关闭');
            relaySocket = undefined;
        };
        relaySocket.onopen = () => {
            websocketStatus.value = 2
            // relayMess(JSON.stringify({
            //     type: 'init',
            //     login_token: userInfo.login_token,
            //     account: userInfo.account
            // }))
            console.log('WebSocket 连接已开启');
        }
    }
}

/**
 * 链接弹幕
 * @param roomId
 * @param uniqueId
 */
function connection(roomId: string, uniqueId: string) {
    let sign = window.getSign(roomId, uniqueId)['X-Bogus'];
    let now = Date.now();
    let wsUrl = `wss://webcast3-ws-web-hl.douyin.com/webcast/im/push/v2/?app_name=douyin_web&version_code=180800&webcast_sdk_version=1.3.0&update_version_code=1.3.0&compress=gzip&internal_ext=internal_src:dim|wss_push_room_id:${roomId}|wss_push_did:${uniqueId}|fetch_time:${now}|seq:1|wss_info:0-${now}-0-0&cursor=t-${now}_r-1_d-1_u-1_h-1&host=https://live.douyin.com&aid=6383&live_id=1&did_rule=3&debug=false&maxCacheMessageNumber=20&endpoint=live_pc&support_wrds=1&im_path=/webcast/im/fetch/&user_unique_id=${uniqueId}&device_platform=web&cookie_enabled=true&screen_width=1920&screen_height=1080&browser_language=zh-CN&browser_platform=Win32&browser_name=Mozilla&browser_version=5.0%20(Windows%20NT%2010.0;%20Win64;%20x64)%20AppleWebKit/537.36%20(KHTML,%20like%20Gecko)%20Chrome/111.0.0.0%20Safari/537.36%20Edg/111.0.1661.62&browser_online=true&tz_name=Asia/Shanghai&identity=audience&room_id=${roomId}&heartbeatDuration=0&signature=${sign}`;
    // 服务地址 发送
    const client = new DyClient();
    client.init(wsUrl);
    client.accept = (message: proto.Message) => {
        if (message) {
            let m = handleMessage(message);
            handleChat(m);
            // renewPos();
            // relayMess(m);
        }
    };
    client.onOff = (flag: boolean) => {
        if (flag) {
            connectCode.value = 200;
        } else {
            connectCode.value = 400;
            gotoConnect()
        }
    };
}

function getGiftAction(type: string, keywords: string) {
    // console.log(keywords)
    let target = triggerController?.messageTriggers.find(e => e.sourceType == type && e.keywords == keywords)
    if (target) {
        return target.action
    } else {
        return 'comment'
    }
}
const pollMessage = () => {
    relayMess(JSON.stringify({
        login_token: "pollMessage",
        account: userInfo.account,
    }));
}
const test = () => {
   let message = {
        id: 1,
        type: 'gift',
        content: '测试',
        nickname: '测试',
        /**
         * 在线观众
         */
        memberCount: 1,
        /**
         * 点赞数
         */
        likeCount: 1,
        /**
         * 主播粉丝数
         */
        followCount: 1,
        /**
         * 累计观看人数
         */
        totalUserCount: 1,
        rank: [],
        gift: {
            count: 1,
            name: '小心心',
            url: '',
            desc: '',
            repeatEnd: Math.round(Math.random())
        }
   }
    handleChat(message)
}

const giftMap = ref(new Map<string, Map<string, number>>());
/**
 * 处理信息
 * @param chat
 */
function handleChat(data: Mess) {
    let type = data.type;
    let sendParams = {
        login_token: userInfo.login_token,
        account: userInfo.account,
    }
    let encryptMessage = {
        playerName: triggerController?.playerNameConfirm ?? '',
        type: data.type,
        nickname: data.nickname,
        content: data.content,
        action: 'comment',
        plaftform: '抖音',
        count: 0
    }
    switch (type) {
        case 'chat':
            chatList!.unshift(data);
            if (chatList?.length == 20) {
                chatList!.pop();
            }
            if (isPushMessageToGame.value) {
                encryptMessage.action = getGiftAction('comment', data.content)
                //发送信息
                relayMess(JSON.stringify({
                    ...sendParams,
                    encryptMessage: encrypt(JSON.stringify(encryptMessage), userInfo.request_token)
                }));
            }
            break;
        case 'member':
            memberCount.value = data.memberCount;
            break;
        case 'like':
            likeCount.value = data.likeCount;
            break;
        case 'gift':
            // console.log(data)
            chatList!.unshift(data);
            if (chatList?.length == 20) {
                chatList!.pop();
            }
            let beforeUser = giftMap.value.get(data.nickname)
            if(beforeUser) {
                let beforeCount = beforeUser.get(data.gift.name);
                if(beforeCount) {
                    if(data.gift.repeatEnd == 0) {
                        encryptMessage.count = data.gift.count - beforeCount
                        beforeUser.set(data.gift.name, data.gift.count)
                    } else {
                        // 标志结束，删除当前礼物信息
                        beforeUser.delete(data.gift.name)
                        // 如果此用户的所有礼物信息没有，则清空该用户
                        if(beforeUser.size == 0) {
                            giftMap.value.delete(data.nickname)
                        }
                    }
                } else {
                    // 如果
                    if(data.gift.repeatEnd == 0) {
                        encryptMessage.count = data.gift.count
                        beforeUser.set(data.gift.name, data.gift.count)
                    }
                }
            } else {
                if(data.gift.repeatEnd == 0) {
                    encryptMessage.count = data.gift.count
                    let currentGiftMap = new Map()
                    currentGiftMap.set(data.gift.name, data.gift.count)
                    giftMap.value.set(data.nickname, currentGiftMap)
                }
            }
            if(encryptMessage.count > 0) {
                encryptMessage.action = getGiftAction('gift', data.gift.name)
                //发送信息
                relayMess(JSON.stringify({
                    ...sendParams,
                    encryptMessage: encrypt(JSON.stringify(encryptMessage), userInfo.request_token)
                }));
            }
            break;
        case 'social':
            followCount.value = data.followCount;
            break;
        case 'room':
            memberCount.value = data.memberCount;
            totalUserCount.value = data.totalUserCount;
            rankList!.length = 0;
            rankList!.push(...data.rank);
            break;
    }
}

/**
 * 更新消息列表位置
 */
function renewPos() {
    if (!messListDom) {
        messListDom = document.getElementById('mess-list');
    }
    // console.log(isStopScroll?.value);
    if (!isStopScroll?.value) {
        messListDom &&
            messListDom.scrollTo({ top: messListDom.scrollHeight - messListDom.clientHeight, behavior: 'smooth' });
    }
}

/**
 * 转发消息
 * @param data
 */
function relayMess(msg: string) {
    // console.log(msg)
    relaySocket && relaySocket?.send(msg);
}
</script>

<style lang="less" scoped>
.dy-form {
    width: 100%;
    height: 100%;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;

    .dy-title {
        position: relative;
        font-size: 18px;
        font-weight: bold;
        padding: 8px 5px;
        border-bottom: 1px solid #ccc;
        margin-bottom: 8px;

        .state {
            font-size: 16px;
            font-weight: normal;

            &.success {
                color: #98d98e;
            }

            &.fail {
                color: #f7315d;
            }
        }
    }

    .dy-room-box {
        max-width: 420px;
        height: 36px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        border: 1px solid #9aa7b1;
        border-radius: 5px;
        overflow: hidden;
        box-sizing: border-box;
        margin: 12px 8px;
        margin-bottom: 24px;
        flex-shrink: 0;

        &.error {
            border-color: #fa5232;
        }

        .dy-room-tag {
            flex-shrink: 0;
            text-align: center;
            padding: 0 12px;
            box-sizing: border-box;
        }

        .dy-room-input {
            min-width: 114px;
            height: 100%;
            font-size: 14px;
            color: #5c4f55;
            flex-grow: 1;
            height: 100%;
            outline: none;
            border: none;
            padding: 0;
        }

        .dy-room-btn {
            cursor: pointer;
            user-select: none;
            flex-shrink: 0;
            outline: none;
            height: 100%;
            border: none;
            padding: 0;
            box-sizing: border-box;
            padding: 0 24px;
            background-color: #a9b7c2;
        }
    }

    .dy-room-info {
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
        padding: 12px 8px;

        .title-box {
            display: flex;
            align-items: center;
            margin: 12px 0;

            img {
                border-radius: 50%;
                width: 64px;
                height: 64px;
                border: 1px solid #ccc;
            }

            span {
                margin-left: 12px;
                font-size: 16px;
                font-weight: bold;
                color: #8b968d;
            }
        }

        .info-item {
            font-size: 14px;
            font-weight: bold;

            &+.info-item {
                margin-top: 8px;
            }

            .tit {
                margin-right: 12px;
                color: #333631;
            }

            .text {
                color: #9e9478;
            }
        }
    }
}
</style>
