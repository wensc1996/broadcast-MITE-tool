<script lang="ts" setup>
import { reactive, ref } from "vue";
import type { ComponentSize, FormInstance, FormRules } from "element-plus";
import {useRouter} from 'vue-router'
import { checkLatestVersion, login } from "../../api/commonApi";
import { ElMessage } from 'element-plus'
import config from "../../../../config";
const router = useRouter()
// do not use same name with ref
const loginForm = reactive({
  accountNumber: "",
  password: "",
});

interface RuleForm {
  accountNumber: string;
  password: string;
}

const rules = reactive<FormRules<RuleForm>>({
  accountNumber: [{ required: true, message: "请输入账号", trigger: "blur" }],
  password: [
    {
      required: true,
      message: "请输入密码",
      trigger: "blur",
    },
  ],
});

const onSubmit = () => {
  login({
    "userId": loginForm.accountNumber,
    "password":loginForm.password
  }).then((res: any) => {
    console.log(res)
    if(res.status == 200 && res.data.code == 0) {
      router.push('/Home')
    } else {
      errorMsg.value = res.data.msg
    }
  })
};
const checkLatest = () => {
  checkLatestVersion().then(res => {
    if(res.status == 200 && res.data.version < config.version) {
      router.push('/Home')
    }
  })
}
const errorMsg = ref('')
</script>
<template>
  <div login class="view col ai-c jc-c">
    <div class="content row jc-sb">
      <div class="content-left">
        <div class="login-title-box">MITE-直播互动工具</div>
        <div class="login-form">
            <el-form :model="loginForm" label-width="auto" :rules="rules">
            <el-form-item label="账号" prop="accountNumber">
                <el-input v-model="loginForm.accountNumber" />
            </el-form-item>
            <el-form-item label="密码" prop="password">
                <el-input v-model="loginForm.password" type="password" />
            </el-form-item>
            <el-form-item label=" ">
                <el-button type="primary" @click="onSubmit">登录</el-button>
                <div style="color: red;margin-left:5px">{{ errorMsg }}</div>
                <!-- <el-button>Cancel</el-button> -->
            </el-form-item>
            </el-form>
        </div>
        <div class="footer">
            如需注册：请联系QQ:1123907924
        </div>

      </div>
      <div class="content-right col jc-c ai-c">
        <div class="row ai-c jc-sb flex1">
          <p style="color: #0df;">版本：{{config.version}} | 发布日期：{{config.releaseDate}}</p>
          <!-- <el-button @click="checkLatest" style="margin: 0 10px;">检查更新</el-button> -->
        </div>
        <p>支持抖音（后续支持：虎牙）弹幕/礼物捕获，关联《我的世界》MITE相关系列,包含MITE-Legend（后续支持：FML mod形式）。可动态调整玩家属性，生成生物，各种互动机制载入</p>
      </div>
    </div>
  </div>
</template>
<style lang="less">
div[login] {
  .content {
    border: 1px solid red;
    border-radius: 5px;
    padding: 20px;
    p{

    }
    .content-left{
        padding-right: 10px;
    }

    .login-title-box {
      text-align: center;
      line-height: 40px;
      font-size: 20px;
    }
    .footer{
        font-size: 14px;
    }
    .content-right{
        padding-left: 10px;
        width: 300px;
        border-left: 1px solid #eee;
    }
  }
}
</style>
