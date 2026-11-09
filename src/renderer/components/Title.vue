<template>
    <div Title>
        <div class="row ai-c window-action jc-sb drag">
            <div class="left row ai-c">
                <div class="title">{{title ?? 'wensc-直播互动工具'}}</div>
                <div class="op-btns row ai-c no-drag" v-if="windowActions?.includes('main')">
                    <img src="../assets/icons/refresh-icon.png" title="刷新" alt="" class="zip-icon" @click="refresh" />
                    <img src="../assets/icons/delete-icon.png" title="清除缓存数据" alt="清除缓存数据" class="zip-icon"
                        @click="clearLocalStroage" style="margin: 0 10px" />
                    <img src="../assets/icons/logout-icon.png" title="退出登录" alt="退出登录" class="zip-icon" @click="close" />
                </div>
            </div>
            <div class="right no-drag row ai-c">
                <img src="../assets/icons/dev-icon.png" alt="" class="dev-icon" @click="openDevTool" v-if="devShow" />
                <div class="skin row ai-c"  v-if="windowActions?.includes('child')">
                    <!-- <img src="../assets/icons/zip-icon.png" title="折叠" alt="" class="zip-icon" @click="toggleSmaller" /> -->
                    <img src="../assets/icons/lock-icon.png" title="层叠置前" v-if="currentSettings.onTop" alt="置于最前"
                        class="lock-icon" @click="toggleOnTop" />
                    <img src="../assets/icons/unlock-icon.png" title="正常层叠" v-else alt="" class="lock-icon"
                        @click="toggleOnTop" />
                    <el-tooltip effect="dark" placement="bottom" :visible="visibleBackgroundSetting">
                        <template #content>
                            <div class="opcity-bar" >
                                <el-color-picker v-model="currentSettings.backgroundColor" show-alpha />
                            </div>
                        </template>
                        <img src="../assets/icons//skin-icon.png" title="背景" alt="" srcset="" class="skin-icon"
                            @click="toggleVisiable" />
                    </el-tooltip>
                </div>
                <div class="size-btn row ai-c">
                    <el-icon color="#fff" @click="minimize" class="window-action-item" title="最小化"  v-if="windowActions?.includes('min')">
                        <Minus />
                    </el-icon>
                    <el-icon color="#fff" @click="maximize" class="window-action-item" title="最大化"
                        v-if="!currentSettings.smaller && windowActions?.includes('max')">
                        <FullScreen />
                    </el-icon>
                    <el-icon color="#fff" @click="close" v-if="windowActions?.includes('close')" class="window-action-item" title="退出">
                        <Close />
                    </el-icon>
                </div>
            </div>
        </div>
    </div>
</template>
<script lang="ts" setup>
import { inject, ref, defineProps, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { useRouter, useRoute } from "vue-router";
import { logoutApi, refreshLoginTokenTime } from "../api/commonApi";

import { useUserInfoStore } from "../store/userInfo";
import { useSettingsHikeStore } from "../store/settingsHike";
import { useMITEInteractionStore } from "../store/miteInteraction";
import { useBroadcastRoomMessage } from "../store/broadcastRoomMessage";
const miteInteractionStore = useMITEInteractionStore()
const settingsHikeStore  = useSettingsHikeStore()
const broadcastRoomMessageStore = useBroadcastRoomMessage()

const userInfoStore = useUserInfoStore();
const router = useRouter();
const route = useRoute();
const props = defineProps<{
    windowActions: string[],
    title: string
}>();
const currentSettings = settingsHikeStore.getCurrentPathSetting(route)

const devShow = ref(process.env.NODE_ENV === "development" || userInfoStore.account == 'wensc' ? true : false);
const logout = () => {
    return logoutApi({
        account: userInfoStore.account,
    })
        .then((res: any) => {
            if (res.code == 0) {
                ElMessage.success("退出成功");
                localStorage.removeItem("userInfo");
                window.electronAPI.windowAction("close", route.path as string);
            } else {
                ElMessage.error("退出失败");
                window.electronAPI.windowAction("close", route.path as string);
            }
        })
        .catch(() => {
            window.electronAPI.windowAction("close", route.path as string);
        });
};
const clearLocalStroage = () => {
    ElMessageBox.confirm("会清除所有本地暂存数据，是否确认清除？", "警告", {
        confirmButtonText: "确认",
        cancelButtonText: "取消",
        type: "warning",
    })
        .then(() => {
            localStorage.removeItem("broadcastRoomMessage");
            localStorage.removeItem("miteInteraction");
            localStorage.removeItem("settingsHike");
            refresh();
            ElMessage({
                type: "success",
                message: "清除成功",
            });
        })
        .catch(() => { });
};
const refresh = () => {
    window.electronAPI.reload();
};

const visibleBackgroundSetting = ref(false);
const toggleVisiable = () => {
    visibleBackgroundSetting.value = !visibleBackgroundSetting.value;
};

const minimize = () => {
    window.electronAPI.windowAction("minimize", route.path as string);
};
const maximize = () => {
    window.electronAPI.windowAction("maximize", route.path as string);
};
const close = () => {
    if(route.name == 'Home'){
        ElMessageBox.confirm("确定退出吗？", "提示", {
            confirmButtonText: "确认",
            cancelButtonText: "取消",
            type: "warning",
        }).then(() => {
            logout()
                .then((res) => {
                    window.electronAPI.windowAction("close", route.path as string);
                })
                .catch(() => {
                    window.electronAPI.windowAction("close", route.path as string);
                });
        }).catch(() => { });
    } else  {
        window.electronAPI.windowAction("close", route.path as string);
    }
};

const toggleOnTop = () => {
    currentSettings.onTop = !currentSettings.onTop;
    window.electronAPI.alwaysTop(currentSettings.onTop, route.name as string);
};
if(currentSettings.onTop){
    window.electronAPI.alwaysTop(currentSettings.onTop, route.name as string);
}
const openDevTool = () => {
    window.electronAPI.openDevTool(route.path);
};
let timer = null;
const refreshAliveTime = () => {
    timer = setInterval(() => {
    refreshLoginTokenTime(userInfoStore).then((res: any) => {
      if (res.code == 0) {
        console.log("刷新token时间成功");
      } else {
        ElMessage.error(res.msg);
      }
    });
  }, 30 *  60 * 1000);
};
watch(route, (route) => {
    if(route.name == 'Home') {
        refreshAliveTime()
    }
} ,{ immediate: true })
// const toggleSmaller = () => {
//     settingStore.smaller = !settingStore.smaller;
//     if (settingStore.smaller) {
//         window.electronAPI.setSize([400, 600]);
//     } else {
//         window.electronAPI.sizeStore();
//     }
// };
</script>
<style lang="less">
div[Title] {
    .left {
        padding: 0 5px;

        .title {
            margin-right: 10px;
            font-weight: bold;
            font-size: 18px;
        }
    }

    .window-action {
        background-color: rgba(0,0,0,0.5);
        color: #fff;

        .window-action-item {
            padding: 10px;
            cursor: pointer;
        }
    }

    .dev-icon {
        height: 24px;
        width: 24px;
        margin-right: 20px;
        cursor: pointer;
    }

    .zip-icon {
        height: 18px;
        width: 18px;
        cursor: pointer;
    }

    .lock-icon {
        height: 18px;
        width: 18px;
        cursor: pointer;
        padding: 10px;
    }

    .skin-icon {
        height: 22px;
        width: 22px;
        cursor: pointer;
    }

    .opcity-bar {
        padding: 20px 0;
    }
}
</style>
