<template>
    <div MITEInteraction>
        <el-form ref="formRef" :model="miteInteractionStore" label-width="auto" class="demo-dynamic">
            <div class="row jc-sb">
                <el-form-item label="游戏推送地址" prop="pushWS" :rules="{
                    required: true,
                    trigger: 'change',
                    message: '请输入游戏推送地址',
                }">
                    <div class="row ai-c">
                        <el-input v-model="miteInteractionStore.pushWS" type="password" placeholder="ws://127.0.0.1:8081" show-password />
                        <el-button type="primary" @click="connectToGame" 
                            :loading="miteInteractionStore.pushWSStatus == CONNECT_STATUS.LOADING"
                            :disabled="miteInteractionStore.pushWSStatus == CONNECT_STATUS.OPEN">转发</el-button>
                    </div>
                </el-form-item>
                <el-switch v-model="miteInteractionStore.isPushMessageToGame" size="large" active-text="消息推送"
                        inactive-text="关闭推送" />
            </div>
            <div class="row ai-c" >
                <el-form-item label="推送玩家名称" prop="playerName" :rules="{
                    required: true,
                    trigger: 'blur',
                    message: '请输入推送玩家名称',
                }">
                    <el-input v-model="miteInteractionStore.playerName" class="suffix-button" @blur="confirmPlayerName"></el-input>
                    <p class="player-name-tips">可以使用"@a"表示全部，"wensc,lucy"表示wensc和lucy，"@a-wensc,lucy"表示除了wensc,lucy之外的全部用户</p>
                </el-form-item>
                
            </div>
            <el-form-item label="MITE版本" prop="currentGameType" :rules="{
                required: true,
                trigger: 'change',
                message: '请选择MITE版本',
            }" class="flex1">
                <el-select placeholder="MITE版本" v-model="miteInteractionStore.currentGameType" class="suffix-button">
                    <el-option v-for="item in gameTypeOptions" :key="item.value" :label="item.label"
                        :value="item.value"></el-option>
                </el-select>
            </el-form-item>
            <div class="row ai-c">
                <el-divider border-style="dotted"/>
                <el-button @click="openGameTriggerWindow" size="small" type="primary">{{miteInteractionStore.isOpenTriggerWindow ? '关闭': '开启'}}独立窗口</el-button>
            </div>
            <div class="action-list">
                <div v-for="(trigger, index) in miteInteractionStore.getCurrentGameActions()?.actions"
                    :key="trigger.key">
                    <el-form-item 
                        style="margin-top: 20px" 
                        :prop="'trigger.' + index + '.playerName'" 
                        label="接收玩家名称"
                        :rules="{
                            required: true,
                            trigger: 'change',
                            validator: validatePass,
                        }" 
                        >
                        <div class="row ai-c flex1">
                            <el-input v-model="trigger.playerNameTemp" :disabled="trigger.action == 'random'" class="suffix-button" @blur="confirmGiftPlayerName(trigger)" placeholder='可以使用"@a"表示全部，"wensc,lucy"表示wensc和lucy，"@a-wensc,lucy"表示除了wensc,lucy之外的全部用户'></el-input>
                            <el-button type="danger" @click.prevent="removeDomain(trigger)">删除</el-button>
                        </div>
                    </el-form-item>
                    <el-form-item  
                        :label="'触发器' + (index + 1)" 
                        :prop="'trigger.' + index + '.value'" 
                        :rules="{
                            required: true,
                            trigger: 'change',
                            validator: validatePass,
                        }">
                        <div class="col flex1">
                            <div class="row ai-c flex1 jc-sb">
                                <el-select v-model="trigger.type" placeholder="类型" size="large"  @change="handleChangeGroupType">
                                    <el-option v-for="item in groupTypeOptions" :disabled="item.disabled"
                                        :key="item.value" :label="item.label" :value="item.value" />
                                </el-select>
                                <el-select-v2 v-model="trigger.keywords" placeholder="关键字" size="default" filterable 
                                    :options="miteInteractionStore.giftOptions" 
                                    :props="{
                                        label: 'name',
                                        value: 'name'
                                    }">
                                    <template #default="{item}">
                                        <div class="col">
                                            <div>{{ item.name }}-{{item.diamond_count}}</div>
                                        </div>
                                    </template>
                                </el-select-v2>
                                <!-- <el-select v-model="trigger.sourceType" placeholder="来源类别" size="large" >
                                    <el-option v-for="item in triggerTypeOptions" :disabled="item.disabled"
                                        :key="item.value" :label="item.label" :value="item.value" />
                                </el-select> -->
                            </div>
                            <div class="row ai-c flex1 jc-sb" style="margin-top: 5px;">
                                <template v-if="trigger.type == TriggerType.GAME">
                                    <el-select v-model="trigger.action" placeholder="执行" size="large" @change="handleRandom(trigger)">
                                        <el-option v-for="item in miteInteractionStore.getCurrentActionOptions()" :key="item.value" :label="item.label" :value="item.value" />
                                    </el-select>
                                </template>
                                <template v-else>
                                    <div class="row" style="margin-right: 10px;">
                                        <span  class="fs-0">盲盒</span>
                                        <el-switch v-model="trigger.timeIsRandom"></el-switch>
                                    </div>
                                    <div class="flex1 row ai-c" v-if="!trigger.timeIsRandom">
                                        <el-input-number v-model="trigger.timeValue" placeholder="正数为加，负数为减" :step="1" step-strictly class="flex1">
                                            
                                        </el-input-number>
                                        <el-select v-model="trigger.timeUnit" placeholder="单位" style="width: 80px;">
                                            <el-option v-for="item in timeUnitOptions" :disabled="item.disabled"
                                                :key="item.value" :label="item.label" :value="item.value" />
                                        </el-select>
                                    </div>
                                    <div class="flex1 row ai-c" v-else>
                                        极端模式<el-switch v-model="trigger.timeForceRandom"></el-switch>
                                        <el-input-number v-model="trigger.timeRandomMin" placeholder="最小值，正数为加，负数为减" :step="1" step-strictly class="flex1"></el-input-number>
                                        <span style="margin:0 5px">秒</span>
                                        <el-input-number v-model="trigger.timeRandomMax" placeholder="最大值，正数为加，负数为减" :step="1" step-strictly class="flex1"></el-input-number>
                                        <span style="margin:0 5px">秒</span>
                                    </div>
                                </template>
                                
                            </div>
                            <el-divider border-style="dotted"/>
                            <div class="row">
                                <el-input placeholder="请输入次数" v-model="trigger.count"></el-input>
                                <el-button @click="handleSend(trigger)" type="warning">测试</el-button>
                            </div>
                        </div>
                    </el-form-item>
                    <el-divider border-style="dotted"/>
                    
                </div>
                <el-form-item>
                    <el-button type="primary" @click="addDomain">增加</el-button>
                </el-form-item>
            </div>
        </el-form>
    </div>
</template>
<script setup lang="ts">
import { ElMessage, FormInstance } from 'element-plus';
import { inject, provide, reactive, ref } from 'vue';
import {
    gameTypeOptions,
    CONNECT_STATUS,
    groupTypeOptions,
    timeUnitOptions
} from "../../utils/index";
import { useMITEInteractionStore } from '../../store/miteInteraction'
import { getGiftListApi } from '../../api/commonApi';
import { TimeUnit, TriggerType } from '../../typings/types';
import { time } from 'console';

let parent = inject<any>('parent')
const handleSend = (trigger: any) => {
    if(!trigger.count) return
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
            count: trigger.count,
            name: trigger.keywords,
            url: '',
            desc: '',
            repeatEnd: 0
        }
    }
    parent && parent.send(message)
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
            count: trigger.count,
            name: trigger.keywords,
            url: '',
            desc: '',
            repeatEnd: 1
        }
    }
    parent && parent.send(message1)
    
}
const miteInteractionStore = useMITEInteractionStore()
const formRef = ref<FormInstance>();

const handleRandom = (trigger:  any) => {
    if(trigger.action == 'random') {
        trigger.playerNameTemp = '@a',
        trigger.playerName = '@a'
    }
}
const handleChangeGroupType = () => {
    formRef.value?.clearValidate()
}
// const channel = new BroadcastChannel('windowSync');
// miteInteractionStore.$subscribe((mutation, state) => {
//     console.log(state)
//     channel.postMessage({
//         type: 'update-game-trigger',
//         data: { state: JSON.stringify(state) }
//     });
// })

const getGiftList  = () => {
    getGiftListApi(627454899625).then((res: any) => {
        if(res.status_code ==  0){
            miteInteractionStore.giftOptions = []
            res.data.pages.forEach((page:any) => {
                page.gifts.forEach((giftItem: any) => {
                    miteInteractionStore.giftOptions.push({
                        name: giftItem.name,
                        diamond_count: giftItem.diamond_count,
                        imgUrl:  giftItem.icon.url_list[0]
                    })
                })
            });
        }
    })
}
getGiftList()
function connectToGame() {
    miteInteractionStore.pushWSStatus = CONNECT_STATUS.LOADING  // 连接中
    if (!miteInteractionStore.pushWSSocket || miteInteractionStore.pushWSSocket.readyState === WebSocket.CLOSED) {
        miteInteractionStore.pushWSSocket = new WebSocket(miteInteractionStore.pushWS);
        miteInteractionStore.pushWSSocket.onclose = (event) => {
            miteInteractionStore.pushWSStatus = CONNECT_STATUS.CLOSE
            console.log('WebSocket 连接已关闭');
            miteInteractionStore.pushWSSocket = undefined;
        };
        miteInteractionStore.pushWSSocket.onerror = (event) => {
            miteInteractionStore.pushWSStatus = CONNECT_STATUS.ERROR
            console.log('WebSocket 连接已关闭');
            miteInteractionStore.pushWSSocket = undefined;
        };
        miteInteractionStore.pushWSSocket.onopen = () => {
            miteInteractionStore.pushWSStatus = CONNECT_STATUS.OPEN
            console.log('WebSocket 连接已开启');
        }
    }
}

const openGameTriggerWindow = () => {
    miteInteractionStore.isOpenTriggerWindow = !miteInteractionStore.isOpenTriggerWindow
    if(miteInteractionStore.isOpenTriggerWindow){
        window.electronAPI.openChildWindow("/Child/GameTriggerWindow");
    } else {
        window.electronAPI.windowAction('close', "/Child/GameTriggerWindow");
    }
}

const removeDomain = (item: any) => {
    const index = miteInteractionStore.getCurrentGameActions()?.actions.indexOf(item);
    if (index !== -1 && index !== undefined) {
        miteInteractionStore.getCurrentGameActions()?.actions.splice(index, 1);
    }
};

const addDomain = () => {
    miteInteractionStore.getCurrentGameActions()?.actions.push({
        type: TriggerType.GAME,
        key: Date.now()+String(Math.round(Math.random() * 10000)),
        sourceType: "gift",
        keywords: "",
        action: "",
        playerNameTemp: miteInteractionStore.playerNameConfirm,
        playerName: miteInteractionStore.playerNameConfirm,
        timeValue: 0,
        timeIsRandom:false,
        timeRandomMin: 0,
        timeRandomMax: 0,
        timeForceRandom: true,
        timeUnit: TimeUnit.SECONDS,
        count: 1
    });
};

const validatePass = (rule: any, value: any, callback: any) => {
    console.log(rule)
    let current = miteInteractionStore.getCurrentGameActions()?.actions[Number(rule.field.split(".")[1])];
    if(current?.type == TriggerType.GAME){
        if (current?.action === "") {
            callback(new Error("请选择操作"));
        }
    }
    if (current?.sourceType === "") {
        callback(new Error("请选择来源类别"));
    } else if (current?.keywords === "") {
        callback(new Error("请输入关键字"));
    }  else if(current?.playerNameTemp === ""){
        callback(new Error("请输入接收玩家名称"));
    } else {
        callback();
    }
};

const confirmPlayerName = () => {
    if(miteInteractionStore.playerName != miteInteractionStore.playerNameConfirm) {
        miteInteractionStore.playerNameConfirm = miteInteractionStore.playerName;
        ElMessage.success("修改成功");
    }
};

const confirmGiftPlayerName = (trigger: any) => {
    if(trigger.playerName != trigger.playerNameTemp) {
        trigger.playerName = trigger.playerNameTemp;
        ElMessage.success("修改成功");
    }
}
</script>
<style lang="less">
div[MITEInteraction]{
    .player-name-tips{
        line-height: 16px;
        color: #aaa;
    }
    .action-list{
        border: 1px solid #eee;
        padding: 5px;
        border-radius: 5px;
    }
}
</style>