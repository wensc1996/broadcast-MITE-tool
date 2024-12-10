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
                    <el-form-item  :label="'触发器' + (index + 1)" 
                        :prop="'trigger.' + index + '.value'" 
                        :rules="{
                            required: true,
                            trigger: 'change',
                            validator: validatePass,
                        }">
                        <div class="row ai-c flex1 jc-sb">
                            <el-select v-model="trigger.sourceType" placeholder="来源类别" size="large" >
                                <el-option v-for="item in triggerTypeOptions" :disabled="item.disabled"
                                    :key="item.value" :label="item.label" :value="item.value" />
                            </el-select>
                            <!-- <el-input v-model="trigger.keywords" placeholder="关键字" style="min-width: 100px" /> -->
                            <el-select-v2 v-model="trigger.keywords" placeholder="关键字" size="default" filterable :options="miteInteractionStore.giftOptions" :props="{
                                label: 'name',
                                value: 'name'
                            }">
                                <template #default="{item}">
                                    <div class="col">
                                        <div>{{ item.name }}-{{item.diamond_count}}</div>
                                    </div>
                                </template>
                            </el-select-v2>
                            <el-select v-model="trigger.action" placeholder="执行" size="large" @change="handleRandom(trigger)">
                                <el-option v-for="item in miteInteractionStore.getCurrentActionOptions()" :key="item.value" :label="item.label" :value="item.value" />
                            </el-select>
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
import { provide, reactive, ref } from 'vue';
import {
    triggerActionOptions,
    triggerTypeOptions,
    gameTypeOptions,
    CONNECT_STATUS,
} from "../../utils/index";
import { useMITEInteractionStore } from '../../store/miteInteraction'
import { getGiftListApi } from '../../api/commonApi';


const miteInteractionStore = useMITEInteractionStore()
const formRef = ref<FormInstance>();

const handleRandom = (trigger:  any) => {
    if(trigger.action == 'random') {
        trigger.playerNameTemp = '@a',
        trigger.playerName = '@a'
    }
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
            res.data.pages.forEach(page => {
                page.gifts.forEach((giftItem) => {
                    miteInteractionStore.giftOptions.push({
                        name: giftItem.name,
                        diamond_count: giftItem.diamond_count,
                        imgUrl:  giftItem.icon.url_list[0]
                    })
                })
            });
        }
        console.log(res)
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
        key: Date.now()+String(Math.round(Math.random() * 10000)),
        sourceType: "gift",
        keywords: "",
        action: "",
        playerNameTemp: miteInteractionStore.playerNameConfirm,
        playerName: miteInteractionStore.playerNameConfirm
    });
};

const validatePass = (rule: any, value: any, callback: any) => {
    console.log(rule)
    let current = miteInteractionStore.getCurrentGameActions()?.actions[Number(rule.field.split(".")[1])];
    if (current?.sourceType === "") {
        callback(new Error("请选择来源类别"));
    } else if (current?.keywords === "") {
        callback(new Error("请输入关键字"));
    } else if (current?.action === "") {
        callback(new Error("请选择操作"));
    } else if(current?.playerNameTemp === ""){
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

const confirmGiftPlayerName = (trigger) => {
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