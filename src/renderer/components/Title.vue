<template>
    <div Title>
        <div class="row ai-c window-action jc-sb drag" :style="titleBarBackground ? { backgroundColor: titleBarBackground } : undefined">
            <div class="left row ai-c">
                <div class="title">{{title ?? 'MITE 直播互动工具'}}</div>
                <div class="op-btns row ai-c no-drag" v-if="windowActions?.includes('main')">
                    <img src="../assets/icons/refresh-icon.png" title="刷新" alt="" aria-label="刷新" role="button" tabindex="0"
                        class="zip-icon" @click="refresh" @keyup.enter="refresh" />
                    <img src="../assets/icons/delete-icon.png" title="清除配置数据" alt="" aria-label="清除配置数据" role="button" tabindex="0"
                        class="zip-icon" @click="clearLocalStroage" @keyup.enter="clearLocalStroage" style="margin: 0 10px" />
                    <img src="../assets/icons/logout-icon.png" title="退出登录" alt="" aria-label="退出登录" role="button" tabindex="0"
                        class="zip-icon" @click="close" @keyup.enter="close" />
                </div>
            </div>
            <div class="right no-drag row ai-c">
                <img src="../assets/icons/dev-icon.png" alt="" aria-label="开发者工具" role="button" tabindex="0"
                    class="dev-icon" @click="openDevTool" @keyup.enter="openDevTool" v-if="devShow" />
                <!-- 点歌/游戏触发/加班子窗口：字体大小倍率（悬浮展开滑轨） -->
                <el-tooltip effect="dark" placement="bottom" :visible="fontSliderVisible" v-if="isFontScaleWindow">
                    <template #content>
                        <div class="font-slider-pop" @mouseenter="onFontPopEnter" @mouseleave="onFontPopLeave">
                            <span class="font-slider-label">字体 {{ Math.round((currentSettings.fontScale ?? 1) * 100) }}%</span>
                            <el-slider v-model="fontScaleLocal" :min="0.6" :max="2" :step="0.05" :format-tooltip="formatFontScale" />
                        </div>
                    </template>
                    <el-icon class="font-scale-icon" title="字体大小" @mouseenter="onFontIconEnter" @mouseleave="onFontIconLeave">
                        <ZoomIn />
                    </el-icon>
                </el-tooltip>
                <div class="skin row ai-c"  v-if="windowActions?.includes('child')">
                    <img src="../assets/icons/lock-icon.png" title="取消置顶" alt="" aria-label="取消置顶" role="button" tabindex="0"
                        v-if="currentSettings.onTop" class="lock-icon" @click="toggleOnTop" @keyup.enter="toggleOnTop" />
                    <img src="../assets/icons/unlock-icon.png" title="窗口置顶" alt="" aria-label="窗口置顶" role="button" tabindex="0"
                        v-else class="lock-icon" @click="toggleOnTop" @keyup.enter="toggleOnTop" />
                    <el-tooltip effect="dark" placement="bottom" :visible="visibleBackgroundSetting">
                        <template #content>
                            <div class="opcity-bar" >
                                <el-color-picker v-model="currentSettings.backgroundColor" show-alpha
                                    @change="closeBackgroundSetting" @visible-change="onColorPickerVisibleChange" />
                            </div>
                        </template>
                        <img src="../assets/icons//skin-icon.png" title="背景" alt="" aria-label="背景颜色" role="button" tabindex="0"
                            class="skin-icon" @click="toggleVisiable" @keyup.enter="toggleVisiable" />
                    </el-tooltip>
                </div>
                <div class="size-btn row ai-c">
                    <el-icon color="#fff" @click="minimize" @keyup.enter="minimize" role="button" tabindex="0"
                        aria-label="最小化" class="window-action-item" title="最小化" v-if="windowActions?.includes('min')">
                        <Minus />
                    </el-icon>
                    <el-icon color="#fff" @click="maximize" @keyup.enter="maximize" role="button" tabindex="0"
                        aria-label="最大化" class="window-action-item" title="最大化"
                        v-if="!currentSettings.smaller && windowActions?.includes('max')">
                        <FullScreen />
                    </el-icon>
                    <el-icon color="#fff" @click="close" @keyup.enter="close" role="button" tabindex="0"
                        aria-label="退出" v-if="windowActions?.includes('close')" class="window-action-item is-close" title="退出">
                        <Close />
                    </el-icon>
                </div>
            </div>
        </div>
    </div>
</template>
<script lang="ts" setup>
import { ref, defineProps, watch, computed } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { useRouter, useRoute } from "vue-router";
import { logoutApi, refreshLoginTokenTime } from "../api/commonApi";
import { useUserInfoStore } from "../store/userInfo";
import { useSettingsHikeStore } from "../store/settingsHike";

const userInfoStore = useUserInfoStore();
const settingsHikeStore  = useSettingsHikeStore()
const router = useRouter();
const route = useRoute();
const props = defineProps<{
    windowActions: string[],
    title: string
}>();
const currentSettings = settingsHikeStore.getCurrentPathSetting(route)

// 点歌、游戏触发、加班子窗口显示字体倍率控件
const isFontScaleWindow = computed(() =>
    ['SongRequestWindow', 'GameTriggerWindow', 'OvertimeWindow'].includes(String(route.name ?? ''))
);
const fontSliderVisible = ref(false);
let fontSliderCloseTimer: ReturnType<typeof setTimeout> | null = null;
const openFontSlider = () => {
    if (fontSliderCloseTimer) { clearTimeout(fontSliderCloseTimer); fontSliderCloseTimer = null; }
    fontSliderVisible.value = true;
};
const closeFontSliderSoon = () => {
    if (fontSliderCloseTimer) clearTimeout(fontSliderCloseTimer);
    fontSliderCloseTimer = setTimeout(() => { fontSliderVisible.value = false; }, 200);
};
const onFontIconEnter = () => openFontSlider();
const onFontIconLeave = () => closeFontSliderSoon();
const onFontPopEnter = () => openFontSlider();
const onFontPopLeave = () => closeFontSliderSoon();
const fontScaleLocal = computed<number>({
    get: () => currentSettings?.fontScale ?? 1,
    set: (value: number) => { if (currentSettings) currentSettings.fontScale = value; },
});
const formatFontScale = (value: number) => `${Math.round(value * 100)}%`;

// 子窗口标题栏背景比界面背景加深一点（主窗口由设计系统接管，不参与）
const isChildWindow = computed(() => route.path.startsWith('/Child/'));
const titleBarBackground = computed(() => {
    if (!isChildWindow.value || !currentSettings) return undefined;
    const { r, g, b, a } = parseColor(currentSettings.backgroundColor);
    // 在界面透明度基础上加深 0.15，最高不超过 1
    const deepA = Math.min(Math.round((a + 0.15) * 100) / 100, 1);
    return `rgba(${r}, ${g}, ${b}, ${deepA})`;
});

// 解析 rgba(r,g,b,a) / rgb(...) / #RRGGBB，失败时回退为不透明黑
function parseColor(color: string): { r: number; g: number; b: number; a: number } {
    const rgba = color?.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)/i);
    if (rgba) return { r: +rgba[1], g: +rgba[2], b: +rgba[3], a: rgba[4] !== undefined ? +rgba[4] : 1 };
    const hex = color?.match(/^#([0-9a-f]{6})$/i);
    if (hex) {
        const n = parseInt(hex[1], 16);
        return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
    }
    return { r: 0, g: 0, b: 0, a: 1 };
}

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
// 颜色选择确定后自动收起背景设置悬浮层
const closeBackgroundSetting = () => {
    visibleBackgroundSetting.value = false;
};
// 颜色选择面板关闭时同样收起外层悬浮层
const onColorPickerVisibleChange = (visible: boolean) => {
    if (!visible) closeBackgroundSetting();
};

const minimize = () => {
    window.electronAPI.windowAction("minimize", route.path as string);
};
const maximize = () => {
    window.electronAPI.windowAction("maximize", route.path as string);
};
const close = () => {
    if(route.path.startsWith('/Main/') && route.name != 'Login'){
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
    if (timer) return;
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
    if(route.path.startsWith('/Main/') && route.name != 'Login') {
        refreshAliveTime()
    }
} ,{ immediate: true })
</script>
<style lang="less">
/* 子窗口沿用原有标题栏样式，保持完全不变 */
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

    .font-scale-icon {
        font-size: 20px;
        color: #fff;
        cursor: pointer;
        padding: 4px;
    }

    .font-slider-pop {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 200px;
        padding: 4px 0;

        .font-slider-label {
            flex-shrink: 0;
            font-size: 12px;
            white-space: nowrap;
        }

        .el-slider {
            flex: 1;
        }
    }

    .opcity-bar {
        padding: 20px 0;
    }
}

/* 主窗口：整站设计系统覆盖（子窗口不受影响） */
body.window-main div[Title] {
    .window-action {
        height: 40px;
        min-height: 40px;
        padding: 0 var(--ui-space-3);
        box-sizing: border-box;
        // 在用户设置的背景色上叠一层半透明黑，让标题栏比内容区更深一点
        background-color: rgba(0, 0, 0, 0.55);
        border-bottom: 1px solid var(--ui-border);
        color: var(--ui-text);

        .window-action-item {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 32px;
            height: 32px;
            padding: 0;
            border-radius: var(--ui-radius-sm);
            color: var(--ui-text-secondary);
            transition: background-color var(--ui-transition), color var(--ui-transition);

            &:hover {
                background-color: var(--ui-surface-hover);
                color: var(--ui-text);
            }

            &.is-close:hover {
                background-color: rgba(242, 109, 109, 0.16);
                color: var(--ui-danger);
            }
        }
    }

    .left {
        padding: 0;

        .title {
            margin-right: var(--ui-space-4);
            font-size: var(--ui-font-sm);
            font-weight: 600;
            letter-spacing: 0.5px;
            color: var(--ui-text);
        }
    }

    .zip-icon,
    .lock-icon,
    .skin-icon,
    .dev-icon {
        border-radius: var(--ui-radius-sm);
        transition: background-color var(--ui-transition);
    }

    .zip-icon {
        width: 16px;
        height: 16px;
        padding: 6px;
    }

    .zip-icon:hover,
    .lock-icon:hover,
    .skin-icon:hover,
    .dev-icon:hover {
        background-color: var(--ui-surface-hover);
    }

    .dev-icon {
        width: 18px;
        height: 18px;
        margin-right: var(--ui-space-3);
        padding: 4px;
    }

    .lock-icon {
        width: 16px;
        height: 16px;
        padding: 8px;
    }

    .skin-icon {
        width: 18px;
        height: 18px;
        padding: 4px;
    }

    .opcity-bar {
        padding: var(--ui-space-2) 0;
    }

    :focus-visible {
        outline: 2px solid var(--ui-primary);
        outline-offset: 2px;
    }
}
</style>
