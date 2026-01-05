<template>
    <div class="l-box">
        <div class="dy-form">
            <div>
                <!-- <el-button @click="testOpen">打开 </el-button> -->
               <!-- <el-button @click="test">测试</el-button>  -->
                <div class="dy-title">直播间信息</div>
                <div class="dy-room-box" :class="{
                    error: broadcastRoomMessage.rnFlag,
                }">
                    <div class="dy-room-tag">房间号</div>
                    <input v-model="broadcastRoomMessage.roomNum" type="text" class="dy-room-input" placeholder="请输入12位房间号"/>
                    <el-button type="primary" @click="gotoConnect" :loading="broadcastRoomMessage.connectCode == -100"
                        :disabled="broadcastRoomMessage.connectCode == 200">连接</el-button>
                </div>
            </div>
            <div>
                <div class="dy-title row jc-sb">
                    <span>加班控制区</span>
                    <span>{{ formatResetTime(miteInteractionStore.resetTime) }}</span>
                </div>
                <div>
                    <div class="row ai-c" style="margin: 10px 0;">
                        <span class="fs-0">修改时间：</span>
                        <el-input v-model="miteInteractionStore.resetTime" :disabled="isBeginTimeCountdown"></el-input>
                        <span class="fs-0"> 秒</span>
                    </div>
                    <div class="time-message-box">
                        <div v-for="message in miteInteractionStore.workTimeMessageList">
                            {{ message }}
                        </div>
                    </div>
                    <el-button-group>
                        <el-button type="primary" @click="beginTimeCountdown" :disabled="isBeginTimeCountdown">开始加班</el-button>
                        <el-button type="warning" @click="pauseTimeCountdown" :disabled="!isBeginTimeCountdown">暂停加班</el-button>
                        <el-popconfirm
                            title="是否确认清除剩余时间？"
                            placement="top-start"
                            confirm-button-text="确定"
                            cancel-button-text="取消"
                            @confirm="resetTimeCountdown"
                        >
                            <template #reference>
                                <el-button type="danger">重置加班</el-button>
                            </template>
                        </el-popconfirm>
                    </el-button-group>
                </div>
            </div>

            <div class="dy-title row jc-sb">
                <div class="row ai-c">
                    <span style="margin-right:5px">弹幕信息</span>
                </div>
                <span 
                    v-if="broadcastRoomMessage.connectCode !== 100" 
                    class="state" 
                    :class="{
                        success: broadcastRoomMessage.connectCode === 200,
                        fail: broadcastRoomMessage.connectCode === 400,
                    }"
                >{{ broadcastRoomMessage.connectCode === 200 ? "连接成功" : "连接失败" }}</span>
               
            </div>
            <div class="row ai-c">
                <el-divider border-style="dotted"/>
                <el-button @click="openChatListWindow" type="primary" size="small">{{broadcastRoomMessage.isOpenChatListWindow  ? '关闭': '开启'}}独立窗口</el-button>
            </div>
            <div class="dy-room-info" v-if="broadcastRoomMessage.connectCode !== 100">
                <div class="title-box">
                    <img :src="broadcastRoomMessage.roomAvatar" alt="头像" />
                    <span>{{ broadcastRoomMessage.roomTitle }}</span>
                </div>
                <div class="info-item">
                    <span class="tit">主播粉丝数：</span>
                    <span class="text">{{ broadcastRoomMessage.followCount }}</span>
                </div>
                <div class="info-item">
                    <span class="tit">累计观看人数：</span>
                    <span class="text">{{ broadcastRoomMessage.totalUserCount }}</span>
                </div>
                <div class="info-item">
                    <span class="tit">在线观众数：</span>
                    <span class="text">{{ broadcastRoomMessage.memberCount }}</span>
                </div>
                <div class="info-item">
                    <span class="tit">点赞数：</span>
                    <span class="text">{{ broadcastRoomMessage.likeCount }}</span>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { DyClient, handleMessage } from '../../utils/client';
import { getAudianceListApi, getRoomInfoApi } from '../../api/commonApi';
import { inject, reactive, ref } from 'vue';
import { encrypt } from '../../utils/crypto';
import { useMITEInteractionStore } from '../../store/miteInteraction'
import {  useBroadcastRoomMessage } from '../../store/broadcastRoomMessage'
import { useUserInfoStore } from '../../store/userInfo'
import { useRoute } from 'vue-router';
import { gameTypeOptions, formatResetTime, formatDate } from '../../utils';
import { useLivePlayers } from '../../store/livePlayers'
import { TimeUnit, TriggerType } from '../../typings/types';

const route = useRoute()
const userInfoStore = useUserInfoStore()

const miteInteractionStore = useMITEInteractionStore()

const broadcastRoomMessage = useBroadcastRoomMessage()

const livePlayers = useLivePlayers()

const openChatListWindow = () => {
    broadcastRoomMessage.isOpenChatListWindow = !broadcastRoomMessage.isOpenChatListWindow
    if(broadcastRoomMessage.isOpenChatListWindow){
        window.electronAPI.openChildWindow("/Child/ChatList");
    } else {
        window.electronAPI.windowAction("close", "/Child/ChatList");
    }
}

const channel = new BroadcastChannel('windowSync');
broadcastRoomMessage.$subscribe((mutation, state) => {
    channel.postMessage({
        type: 'update-room-message',
        data: { state: JSON.stringify(state) }
    });
})

miteInteractionStore.$subscribe((mutation, state) => {
    channel.postMessage({
        type: 'update-trigger-message',
        data: { state: JSON.stringify(state)}
    });
})
let timer: any;
const isBeginTimeCountdown = ref(false)

const beginTimeCountdown = () => {
    timer = setInterval(() => {
        if(miteInteractionStore.resetTime  > 0){
            miteInteractionStore.resetTime -= 1;
        }
    }, 1000)
    isBeginTimeCountdown.value = true
}
const pauseTimeCountdown = () => {
    if(timer){
        clearInterval(timer)
        timer = undefined
    }
    isBeginTimeCountdown.value = false
}
const resetTimeCountdown = () => {
    miteInteractionStore.resetTime = 0;
    pauseTimeCountdown();
}

livePlayers.$subscribe((mutation, state) => {
    channel.postMessage({
        type: 'update-live-players',
        data: { state: JSON.stringify(state) }
    });
})



/**
 * 连接直播间
 */
function gotoConnect() {
    broadcastRoomMessage.connectCode = -100;
    if (!broadcastRoomMessage.roomNum) {
        broadcastRoomMessage.rnFlag = true;
        return;
    }
    if (!/\d{8,12}/.test(broadcastRoomMessage.roomNum)) {
        broadcastRoomMessage.rnFlag = true;
        return;
    }
    broadcastRoomMessage.rnFlag = false;
    window.electronAPI.openDouyinWindow(`https://live.douyin.com/${broadcastRoomMessage.roomNum}`);
    // setTimeout(() => {
    //     getRoomInfoApi(broadcastRoomMessage.roomNum)
    //     .then((res: any) => {
    //         window.electronAPI.closeDouyinWindow();
    //         broadcastRoomMessage.roomAvatar = res.avatar;
    //         broadcastRoomMessage.roomTitle = res.roomTitle;
    //         if (!res.roomId || !res.uniqueId) {
    //             // 房间ID和uniqueID获取失败
    //             broadcastRoomMessage.connectCode = 400;
    //             // gotoConnect()
    //         } else {
    //             connection(res.roomId, res.uniqueId);
    //         }
    //     })
    //     .catch((err: any) => {
    //         console.error(err);
    //         window.electronAPI.closeDouyinWindow();
    //     });
    // }, 3000)
}
const hadnleGottedDouyinHtml = (param) => {
    let res = JSON.parse(param)
    
    broadcastRoomMessage.roomAvatar = res.avatar;
    broadcastRoomMessage.roomTitle = res.roomTitle;
    if (!res.roomId || !res.uniqueId) {
        // 房间ID和uniqueID获取失败
        broadcastRoomMessage.connectCode = 400;
        // gotoConnect()
    } else {
        connection(res.roomId, res.uniqueId);
    }
}
window.hadnleGottedDouyinHtml = hadnleGottedDouyinHtml
const roomIdLocal = ref<string>('')
/**
 * 链接弹幕
 * @param roomId
 * @param uniqueId
 */
function connection(roomId: string, uniqueId: string) {
    let sign = window.getSign(roomId, uniqueId)['X-Bogus'];
    roomIdLocal.value = roomId;
    let now = Date.now();
    let wsUrl = `wss://webcast3-ws-web-hl.douyin.com/webcast/im/push/v2/?app_name=douyin_web&version_code=180800&webcast_sdk_version=1.3.0&update_version_code=1.3.0&compress=gzip&internal_ext=internal_src:dim|wss_push_room_id:${roomId}|wss_push_did:${uniqueId}|fetch_time:${now}|seq:1|wss_info:0-${now}-0-0&cursor=t-${now}_r-1_d-1_u-1_h-1&host=https://live.douyin.com&aid=6383&live_id=1&did_rule=3&debug=false&maxCacheMessageNumber=20&endpoint=live_pc&support_wrds=1&im_path=/webcast/im/fetch/&user_unique_id=${uniqueId}&device_platform=web&cookie_enabled=true&screen_width=1920&screen_height=1080&browser_language=zh-CN&browser_platform=Win32&browser_name=Mozilla&browser_version=5.0%20(Windows%20NT%2010.0;%20Win64;%20x64)%20AppleWebKit/537.36%20(KHTML,%20like%20Gecko)%20Chrome/111.0.0.0%20Safari/537.36%20Edg/111.0.1661.62&browser_online=true&tz_name=Asia/Shanghai&identity=audience&room_id=${roomId}&heartbeatDuration=0&signature=${sign}`;
    // 服务地址 发送
    const client = new DyClient();
    client.init(wsUrl);
    client.accept = (message: proto.Message) => {
        if (message) {
            let m = handleMessage(message);
            handleChat(m);
        }
    };
    client.onOff = (flag: boolean) => {
        if (flag) {
            broadcastRoomMessage.connectCode = 200;
        } else {
            broadcastRoomMessage.connectCode = 400;
            gotoConnect()
        }
    };
}

function getAudianceList() {
    setInterval(() => {
        if(roomIdLocal.value){
            getAudianceListApi(roomIdLocal.value).then((res: any) => {
                // console.log(res);
                livePlayers.playerList = res.data.ranks
            });
        }
    }, 10000)
}
getAudianceList()

function getCurrentHotMessage() {
    setInterval(() => {
        if(livePlayers.hotMessageList.length) {
            Object.assign(livePlayers.currentActivePlayer, livePlayers.hotMessageList.shift())
        }
    }, 2000)
}
getCurrentHotMessage()
/**
 * 生成指定范围内的随机整数
 * @param min 最小值（包含）
 * @param max 最大值（包含）
 * @returns 范围内的随机整数
 */
function getRandomInt(min: number, max: number): number {
    min = Math.ceil(min);
    max = Math.floor(max);
    return Math.floor(Math.random() * (max - min + 1)) + min;
}
function getGiftAction(type: string, keywords: string) {
    // console.log(keywords)
    let target = miteInteractionStore.getCurrentGameActions()?.actions.find(e => e.sourceType == type && e.keywords == keywords)
    if (target) {
        if(target.type == TriggerType.GAME){
            if(target.action == 'random') {
                let targetGame = gameTypeOptions.find(gameType => miteInteractionStore.currentGameType  == gameType.value)
                if(targetGame){
                    let currentChoise = targetGame.actions.filter(e => e.value != "random")
                    return currentChoise[Math.floor(Math.random() * currentChoise.length)].value
                } else {
                    return 'comment'
                }
            } else {
                return target.action
            }
        } else {
            return 'comment'
        }
    } else {
        return 'comment'
    }
}
function getGiftPlayerName(type: string, keywords: string) {
    // console.log(keywords)
    let target = miteInteractionStore.getCurrentGameActions()?.actions.find(e => e.sourceType == type && e.keywords == keywords)
    if (target) {
        return target.playerName
    } else {
        return miteInteractionStore.playerNameConfirm ?? "@a"
    }
}
const testOpen = () =>  {
    window.open('https://wensc.cn')
}
const test = () => {
    let message = {
        id: 1,
        type: 'gift',
        content: '小心送给主播粉丝团灯牌1个',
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
            count: 999,
            name: '小心心',
            url: '',
            desc: '',
            repeatEnd: 0
        }
    }
    handleChat(message)
    let message1 = {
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
            count: 999,
            name: '小心心',
            url: '',
            desc: '',
            repeatEnd: 1
        }
    }
    handleChat(message1)
}
const giftMap = ref(new Map<string, Map<string, number>>());
/**
 * 处理信息
 * @param chat
 */
function handleChat(data: Mess) {
    let type = data.type;
    let sendParams = {
        login_token: userInfoStore.login_token,
        account: userInfoStore.account,
    }
    data.nickname = data.nickname.replace(/[\(\)（）]/g, '')
    let encryptMessage = {
        playerName: miteInteractionStore.playerNameConfirm ?? '@a',
        type: data.type,
        nickname: data.nickname.replace(/[()（）]/g, ''),
        content: data.content.replace(/[()（）]/g, ''),
        action: 'comment',
        plaftform: '抖音',
        count: 0
    }
    switch (type) {
        case 'chat':
            broadcastRoomMessage.chatList!.unshift(data);
            if (broadcastRoomMessage.chatList?.length == 20) {
                broadcastRoomMessage.chatList!.pop();
            }
            if (miteInteractionStore.isPushMessageToGame) {
                encryptMessage.action = getGiftAction('comment', data.content)
                //发送信息
                relayMess(JSON.stringify({
                    ...sendParams,
                    encryptMessage: encrypt(JSON.stringify(encryptMessage), userInfoStore.request_token)
                }));
            }
            break;
        case 'member':
            addHotMessage(data)
            broadcastRoomMessage.memberCount = data.memberCount;
            break;
        case 'like':
            addHotMessage(data)
            broadcastRoomMessage.likeCount = data.likeCount;
            break;
        case 'gift':
            broadcastRoomMessage.giftList!.unshift(data);
            let beforeUser = giftMap.value.get(data.nickname)
            if (beforeUser) {
                let beforeCount = beforeUser.get(data.gift.name);
                if (beforeCount) {
                    if (data.gift.repeatEnd == 0) {
                        if(data.gift.count > beforeCount){
                            encryptMessage.count = data.gift.count - beforeCount
                        }  else {
                            encryptMessage.count = data.gift.count
                        }
                        beforeUser.set(data.gift.name, data.gift.count)
                    } else {
                        // 标志结束，删除当前礼物信息
                        beforeUser.delete(data.gift.name)
                        // 如果此用户的所有礼物信息没有，则清空该用户
                        if (beforeUser.size == 0) {
                            giftMap.value.delete(data.nickname)
                        }
                    }
                } else {
                    // 如果
                    if (data.gift.repeatEnd == 0) {
                        encryptMessage.count = data.gift.count
                        beforeUser.set(data.gift.name, data.gift.count)
                    }
                }
            } else {
                if (data.gift.repeatEnd == 0) {
                    encryptMessage.count = data.gift.count
                    let currentGiftMap = new Map()
                    currentGiftMap.set(data.gift.name, data.gift.count)
                    giftMap.value.set(data.nickname, currentGiftMap)
                }
            }
            if (encryptMessage.count > 0) {
                
                if (miteInteractionStore.isPushMessageToGame) {
                    encryptMessage.action = getGiftAction('comment', data.content)
                    //发送信息
                    relayMess(JSON.stringify({
                        ...sendParams,
                        encryptMessage: encrypt(JSON.stringify(encryptMessage), userInfoStore.request_token)
                    }));
                }
                encryptMessage.action = getGiftAction('gift', data.gift.name)
                encryptMessage.playerName = getGiftPlayerName('gift', data.gift.name)
                calcTime('gift', data.gift.name, encryptMessage)
                //发送信息
                relayMess(JSON.stringify({
                    ...sendParams,
                    encryptMessage: encrypt(JSON.stringify(encryptMessage), userInfoStore.request_token)
                }));
            }
            break;
        case 'social':
            addHotMessage(data)
            broadcastRoomMessage.followCount = data.followCount;
            break;
        case 'room':
            broadcastRoomMessage.memberCount = data.memberCount;
            broadcastRoomMessage.totalUserCount = data.totalUserCount;
            broadcastRoomMessage.rankList!.length = 0;
            broadcastRoomMessage.rankList!.push(...data.rank);
            break;
    }
}

let parent = inject<any>('parent')
parent.send = handleChat

function calcTime(type: string, keywords: string, encryptMessage: any){
    
    let target = miteInteractionStore.getCurrentGameActions()?.actions.find(e => e.sourceType == type && e.keywords == keywords)
    if(target && target.type == TriggerType.TIME){
        let timeTotal = 0
        if(target?.timeIsRandom) {
            if(target.timeForceRandom){
                timeTotal = getRandomInt(target.timeRandomMin, target.timeRandomMax) * encryptMessage.count
            } else {
                for (let index = 0; index < encryptMessage.count; index++) {
                    timeTotal += getRandomInt(target.timeRandomMin, target.timeRandomMax)
                }
            }
            miteInteractionStore.resetTime += timeTotal
        } else {
            timeTotal = (target.timeUnit == TimeUnit.SECONDS ? target.timeValue : target.timeUnit == TimeUnit.MINUTES ? target.timeValue * 60 : target.timeValue * 60 * 60) * encryptMessage.count
            miteInteractionStore.resetTime += timeTotal
        }
        miteInteractionStore.workTimeMessageList.unshift(`${formatDate(new Date(), 'hh:mm:ss')}[${encryptMessage.nickname}]：${timeTotal > 0 ? '增加了'+ formatResetTime(timeTotal) : '减少了' + formatResetTime(-timeTotal)}`)
        if(miteInteractionStore.resetTime < 0) {
            miteInteractionStore.resetTime = 0
        }
    }
}

function addHotMessage(data: Mess) {
    livePlayers.hotMessageList!.push(data);
}

/**
 * 转发消息
 * @param data
 */
function relayMess(msg: string) {
    // console.log(msg)
    miteInteractionStore.pushWSSocket?.send(msg);
}
</script>

<style lang="less" scoped>
.time-message-box{
    height: 100px;
    overflow-y: scroll;
    border: 1px solid #aaa;
    padding: 5px;
    margin: 5px 0;
    border-radius: 5px;
}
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
