<script lang="ts" setup>
import { reactive, ref } from "vue";
import {
  ElMessage,
  type ComponentSize,
  type FormInstance,
  type FormRules,
} from "element-plus";
import config from "../../../../tool-config";
import { login, refreshLoginTokenTime } from "@/renderer/api/commonApi";
import { useRouter } from "vue-router";
const router = useRouter();
// do not use same name with ref
const loginStr = localStorage.getItem("loginForm");
const loginForm = reactive(
  loginStr
    ? JSON.parse(loginStr)
    : {
        accountNumber: "",
        password: "",
      }
);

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
let userInfoStr = localStorage.getItem("userInfo");
let userInfo = userInfoStr ? JSON.parse(userInfoStr) : null;
const onSubmit = () => {
  login({
    account: loginForm.accountNumber,
    password: loginForm.password,
    login_token: userInfo ? userInfo.login_token : null,
    version: config.version
  }).then((res: any) => {
    console.log(res);
    if (res.code == 0) {
      localStorage.setItem("loginForm", JSON.stringify(loginForm));
      res.data.password = loginForm.password;
      userInfo = res.data;
      localStorage.setItem("userInfo", JSON.stringify(res.data));
      refreshAliveTime();
      router.push("/Home");
    } else {
      res.msg && ElMessage.error(res.msg);
    }
  });
};
const refreshAliveTime = () => {
  let timer = setInterval(() => {
    refreshLoginTokenTime(userInfo).then((res: any) => {
      if (res.code == 0) {
        console.log("刷新token时间成功");
      } else {
        ElMessage.error(res.msg);
      }
    });
  }, 30 * 60 * 1000);
};
const checkLatest = () => {
  // checkLatestVersion().then(res => {
  //   if(res.status == 200 && res.data.version < config.version) {
  //     router.push('/Home')
  //   }
  // })
};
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
              <el-input
                v-model="loginForm.password"
                type="password"
                @keyup.enter="onSubmit"
              />
            </el-form-item>
            <el-form-item label=" ">
              <el-button type="primary" @click="onSubmit">登录</el-button>
              <!-- <el-button>Cancel</el-button> -->
            </el-form-item>
          </el-form>
        </div>
        <div class="footer">如需注册：请联系QQ:1123907924</div>
      </div>
      <div class="content-right col jc-c ai-c">
        <div class="row ai-c jc-sb flex1">
          <p style="color: #0df">
            版本：{{ config.version }} | 发布日期：{{ config.releaseDate }}
          </p>
          <!-- <el-button @click="checkLatest" style="margin: 0 10px;">检查更新</el-button> -->
        </div>
        <p>
          支持抖音（后续支持：虎牙）弹幕/礼物捕获，关联《我的世界》MITE相关系列,包含MITE-Legend（后续支持：FML
          mod形式）。可动态调整玩家属性，生成生物，各种互动机制载入
        </p>
      </div>
    </div>
  </div>
</template>
<style lang="less">
div[login] {
  // background-image: url("../../assets/images/wallpaper_minecraft_pc_bundle_1920x1080.png");
  background-size: cover;
  background-repeat: no-repeat;
  .el-form-item__label {
    color: #fff;
  }
  .content {
    border: 2px solid red;
    border-radius: 5px;
    padding: 20px;
    background-color: rgba(0, 0, 0, 0.8);
    color: #fff;
    .content-left {
      padding-right: 10px;
    }

    .login-title-box {
      text-align: center;
      line-height: 40px;
      font-size: 20px;
    }
    .footer {
      font-size: 14px;
    }
    .content-right {
      padding-left: 10px;
      width: 300px;
      border-left: 1px solid #eee;
    }
  }
}
</style>
