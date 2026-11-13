<script lang="ts" setup>
import { reactive, ref } from "vue";
import { ElMessage, type FormInstance, type FormRules } from "element-plus";
import config from "../../../../tool-config";
import { login } from "../../api/commonApi";
import { useRouter } from "vue-router";
import { useUserInfoStore } from '../../store/userInfo'

const userInfoStore = useUserInfoStore()
const router = useRouter();
const formRef = ref<FormInstance>();
const loading = ref(false);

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
  password: [{ required: true, message: "请输入密码", trigger: "blur" }],
});

const onSubmit = async () => {
  if (!formRef.value) return;
  try {
    await formRef.value.validate();
  } catch (e) {
    return;
  }
  loading.value = true;
  try {
    const res: any = await login({
      account: loginForm.accountNumber,
      password: loginForm.password,
      login_token: userInfoStore.login_token ?? null,
      version: config.version
    });
    if (res.code == 0) {
      localStorage.setItem("loginForm", JSON.stringify(loginForm));
      Object.assign(userInfoStore, res.data)
      ElMessage.success("登录成功");
      router.push("/Main/Home");
    } else {
      ElMessage.error(res.msg || "登录失败，请检查账号密码");
    }
  } catch (e) {
    ElMessage.error("网络异常，请稍后重试");
  } finally {
    loading.value = false;
  }
};
</script>

<template>
  <div login class="view col ai-c jc-c">
    <div class="login-shell row">
      <section class="login-card" aria-labelledby="login-title">
        <div class="login-brand">
          <h1 id="login-title">MITE 直播互动工具</h1>
          <p>抖音直播间消息接入 · 游戏互动触发</p>
        </div>
        <el-form ref="formRef" :model="loginForm" :rules="rules" label-position="top" @submit.prevent="onSubmit">
          <el-form-item label="账号" prop="accountNumber">
            <el-input v-model="loginForm.accountNumber" placeholder="请输入账号" autocomplete="username"
              aria-label="账号" @keyup.enter="onSubmit" />
          </el-form-item>
          <el-form-item label="密码" prop="password">
            <el-input v-model="loginForm.password" type="password" show-password placeholder="请输入密码"
              autocomplete="current-password" aria-label="密码" @keyup.enter="onSubmit" />
          </el-form-item>
          <el-button type="primary" class="login-submit" :loading="loading" @click="onSubmit">登录</el-button>
        </el-form>
        <p class="login-footer">如需注册，请联系 QQ：1123907924</p>
      </section>

      <aside class="login-aside" aria-label="版本与功能说明">
        <div class="version-badge">版本 {{ config.version }} · {{ config.releaseDate }}</div>
        <p>支持抖音（后续支持虎牙）弹幕 / 礼物捕获，关联《我的世界》MITE 系列，包含 MITE-Legend（后续支持 FML mod 形式）。可动态调整玩家属性、生成生物、载入各类互动机制。</p>
      </aside>
    </div>
  </div>
</template>

<style lang="less">
div[login] {
  background-image: url("../../assets/images/wallpaper_minecraft_pc_bundle_1920x1080.png");
  background-size: cover;
  background-repeat: no-repeat;
  background-position: center;
  color: #fff;
  padding: 24px;

  .login-shell {
    gap: 24px;
    align-items: stretch;
    max-width: 880px;
    width: 100%;
  }

  .login-card,
  .login-aside {
    background-color: rgba(13, 16, 20, 0.88);
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 10px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  }

  .login-card {
    flex: 1 1 380px;
    padding: 32px;
  }

  .login-brand {
    margin-bottom: 24px;

    h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 600;
      line-height: 1.4;
    }

    p {
      margin: 4px 0 0;
      font-size: 12px;
      color: rgba(255, 255, 255, 0.62);
    }
  }

  .el-form-item__label { color: rgba(255, 255, 255, 0.82); }

  .login-submit {
    width: 100%;
    margin-top: 8px;
  }

  .login-footer {
    margin: 24px 0 0;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.55);
    text-align: center;
  }

  .login-aside {
    flex: 0 1 300px;
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 16px;

    .version-badge {
      align-self: flex-start;
      padding: 4px 8px;
      border-radius: 999px;
      border: 1px solid rgba(240, 180, 41, 0.4);
      background: rgba(240, 180, 41, 0.12);
      color: #f0b429;
      font-size: 12px;
      font-weight: 500;
    }

    p {
      margin: 0;
      font-size: 14px;
      line-height: 1.7;
      color: rgba(255, 255, 255, 0.72);
    }
  }
}

@media (max-width: 768px) {
  div[login] {
    padding: 12px;

    .login-shell { flex-direction: column; }
    .login-card { padding: 24px 16px; }
    .login-aside { display: none; }
  }
}
</style>
