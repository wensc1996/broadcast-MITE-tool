<script setup lang="ts">
import { ref, reactive, provide, readonly } from "vue";
import Left from "../components/Left.vue";
import Right from "../components/Right.vue";
import { Action, ElMessage,ElMessageBox , type FormInstance } from "element-plus";
import {triggerActionOptions, triggerTypeOptions, formatDate,gameTypeOptions} from '../utils/index'
import { logoutApi } from "../api/commonApi";
import {useRouter} from 'vue-router'
const router = useRouter()
const refresh = () => {
  window.electronAPI.reload();
};
const handleIgnoreMouse = (flag: boolean) => {
  if(flag)  {
    if(isAlwaysTop.value) {
      window.electronAPI.setIgnoreMouseEvent(true, { forward: true })
    } else {
      window.electronAPI.setIgnoreMouseEvent(false)
    }
  }  else  {
    window.electronAPI.setIgnoreMouseEvent(false)
  }
}

const formRef = ref<FormInstance>();
const saved = localStorage.getItem("triggerController");
const triggerController = reactive<TriggerController>(
  saved
    ? JSON.parse(saved)
    : {
        playerName: "",
        playerNameConfirm: "",
        gameType: "",
        messageTriggers: [
          {
            key: 1,
            sourceType: "",
            keywords: "",
            action: "",
          },
        ],
      }
);
triggerController.playerName = triggerController.playerNameConfirm


const removeDomain = (item: DomainItem) => {
  const index = triggerController.messageTriggers.indexOf(item);
  if (index !== -1) {
    triggerController.messageTriggers.splice(index, 1);
  }
};

const addDomain = () => {
  triggerController.messageTriggers.push({
    key: Date.now(),
    sourceType: "",
    keywords: "",
    action: "",
  });
};

const resetForm = (formEl: FormInstance | undefined) => {
  if (!formEl) return;
  formEl.resetFields();
};
// 弹幕表
const chatList = reactive<Mess[]>([]);
// 点赞送礼榜
const rankList = reactive<RankItem[]>([]);
// 是否停止自动滚动
const isStopScroll = ref(false);

const smallaer = ref(false);

const isAlwaysTop = ref(false);
const changeAlwaysTop = () => {
  isAlwaysTop.value = !isAlwaysTop.value;

  window.electronAPI.alwaysTop(isAlwaysTop.value);
};

const validatePass = (rule: any, value: any, callback: any) => {
  let current = triggerController.messageTriggers[Number(rule.field.split(".")[1])];
  if (current.sourceType === "") {
    callback(new Error("请选择来源类比"));
  } else if (current.keywords === "") {
    callback(new Error("请输入关键字"));
  } else if (current.action === "") {
    callback(new Error("请选择操作"));
  } else {
    callback();
  }
};

const handleChangeTrigger = () => {
  localStorage.setItem("triggerController", JSON.stringify(triggerController));
};

const clearLocalStroage = () => {
  ElMessageBox.confirm(
    '会清除所有本地暂存数据，是否确认清除？',
    '警告',
    {
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      type: 'warning',
    }
  )
    .then(() => {
      localStorage.removeItem("broadcastInfo");
      localStorage.removeItem("triggerController");
      refresh();
      ElMessage({
        type: 'success',
        message: '清除成功',
      })
    })
    .catch(() => {
    })
};
const opcity = ref(1);
const handleChangeOpcity = () => {
  window.electronAPI.setOpcity(opcity.value);
};
let userInfoStr = localStorage.getItem('userInfo')
let userInfo = userInfoStr ? JSON.parse(userInfoStr): null
const logout =  () => {
  if(userInfo){
    logoutApi(userInfo).then((res:  any) => {
      if(res.code == 0) {
        ElMessage.success('退出成功')
        localStorage.removeItem('userInfo')
        router.push('/Login')
      } else {
        ElMessage.error('退出失败')
      }
    })
  }
}
const confirmPlayerName  = () => {
  triggerController.playerNameConfirm = triggerController.playerName
  handleChangeTrigger()
  ElMessage.success('修改成功')
}
provide("smallaer", smallaer);
provide("chatList", chatList);
provide("chatList", chatList);
provide("rankList", rankList);
provide("triggerController", triggerController);
provide("isStopScroll", readonly(isStopScroll));
provide("setIsStopScroll", (value: boolean) => {
  isStopScroll.value = value;
});
window.electronAPI.sendMessage("Hello from App.vue!");
</script>

<template>
  <div class="row jc-sb" style="border-bottom: 1px solid #aaa; padding: 10px 20px">
    <div class="control-btn-left">
      <template v-if="!smallaer">
        <div>
          <el-button @click="refresh" type="primary">刷新</el-button>
          <el-button @click="clearLocalStroage" type="danger">清除存储数据</el-button>
          <el-button @click="logout" type="warning">退出登录</el-button>
        </div>
        <div v-if="userInfo" class="user-info">
          <div class="user-info-item">账号：{{ userInfo.account }}</div>
          <div class="user-info-item">开始时间：{{ formatDate(new Date(userInfo.start_date)) }} 结束时间：{{ formatDate(new Date(userInfo.end_date)) }}</div>
        </div>
      </template>
    </div>
    <div class="control-btn-right">
      <el-button @click="smallaer = !smallaer" type="primary">折叠</el-button>
      <el-button @click="changeAlwaysTop" type="primary">置于最前</el-button>
      <div class="row ai-c">
        <span class="fs-0">透明度：</span>
        <el-slider
          v-model="opcity"
          :max="1"
          :min="0.1"
          :step="0.1"
          @change="handleChangeOpcity"
        />
      </div>
    </div>
  </div>
  <div class="main row jc-sb" @mouseenter="handleIgnoreMouse($event, true)" @mouseleave="handleIgnoreMouse(false)">
    <div class="left flex1" v-if="!smallaer">
      <el-form
        ref="formRef"
        style="max-width: 600px"
        :model="triggerController"
        label-width="auto"
        class="demo-dynamic"
        @change="handleChangeTrigger"
      >
        <div class="row ai-c jc-sb" style="border-bottom:1px solid #eee">
          <el-form-item
            label="玩家名称"
            prop="playerName"
            :rules="{
              required: true,
              trigger: 'change',
              message: '请输入玩家名称',
            }"
          >
            <el-input v-model="triggerController.playerName" class="suffix-button" @blur="confirmPlayerName"></el-input>
          </el-form-item>
          <el-form-item
            label="MITE版本"
            prop="gameType"
            :rules="{
              required: true,
              trigger: 'change',
              message: '请输入玩家名称',
            }"
            class="flex1"
          >
            <el-select 
              placeholder="MITE版本"
              v-model="triggerController.gameType" class="suffix-button">
              <el-option v-for="item in gameTypeOptions" 
                :key="item.value"
                :label="item.label"
                :value="item.value"
              ></el-option>
            </el-select>
          </el-form-item>
        </div>
        <el-form-item
          style="margin-top: 20px;"
          v-for="(trigger, index) in triggerController.messageTriggers"
          :key="trigger.key"
          :label="'触发器' + (index + 1)"
          :prop="'trigger.' + index + '.value'"
          :rules="{
            required: true,
            trigger: 'change',
            validator: validatePass,
          }"
        >
          <div class="row ai-c flex1 jc-sb">
            <el-select
              v-model="trigger.sourceType"
              placeholder="来源类别"
              size="large"
              @change="handleChangeTrigger"
            >
              <el-option
                v-for="item in triggerTypeOptions"
                :disabled="item.disabled"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
            <el-input
              v-model="trigger.keywords"
              placeholder="关键字"
              style="min-width: 100px"
            />
            <el-select
              v-model="trigger.action"
              placeholder="执行"
              size="large"
              @change="handleChangeTrigger"
            >
              <el-option
                v-for="item in triggerActionOptions"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>

            <el-button
              type="danger"
              @click.prevent="removeDomain(trigger)"
              v-if="triggerController.messageTriggers.length != 1"
            >
              删除
            </el-button>
          </div>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="addDomain">增加</el-button>
          <!-- <el-button @click="resetForm(formRef)">Reset</el-button> -->
        </el-form-item>
      </el-form>
    </div>
    <div class="right flex1">
      <Left></Left>
      <Right></Right>
    </div>
  </div>
</template>

<style scoped lang="less">
.user-info{
    margin-top: 5px;
    padding: 5px;
    border: 1px  solid #eee;
    .user-info-item{
      line-height: 20px;
    }
  }
.main {
  
  .left {
    // width: 50%;
    padding: 0 10px;
    margin-top: 30px;
  }
  .right {
    // width: 50%;
    padding: 0 10px;
  }
  .control-btn-right {
    padding: 0 10px;
  }
}
</style>
