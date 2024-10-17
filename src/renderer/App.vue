<template>
    <div class="view col overflow-y-h" App>
        <div class="row ai-c window-action jc-sb drag">
            <div class="left"></div>
            <div class="right no-drag row ai-c">
                <div class="skin row ai-c">
                    <img src="./assets/icons/zip-icon.png" alt="" class="zip-icon" @click="toggleSmaller">
                    <img src="./assets/icons/lock-icon.png" v-if="settingStore.onTop" alt="" class="lock-icon"
                        @click="toggleOnTop">
                    <img src="./assets/icons/unlock-icon.png" v-else alt="" class="lock-icon" @click="toggleOnTop">
                    <el-tooltip effect="dark" placement="bottom" :visible="visibleBackgroundSetting">
                        <template #content>
                            <div class="opcity-bar">
                                <el-color-picker v-model="settingStore.backgroundColor" show-alpha />
                            </div>
                        </template>
                        <img src="./assets/icons//skin-icon.png" alt="" srcset="" class="skin-icon"
                            @click="toggleVisiable">
                    </el-tooltip>
                </div>
                <div class="size-btn row ai-c">
                    <el-icon color="#fff" @click="minimize" class="window-action-item">
                        <Minus />
                    </el-icon>
                    <el-icon color="#fff" @click="maximize" class="window-action-item">
                        <FullScreen />
                    </el-icon>
                    <el-icon color="#fff" @click="close" class="window-action-item">
                        <Close />
                    </el-icon>
                </div>
            </div>
        </div>
        <div class="flex1 content overflow-y" :style="{
            background: positiveChangeBackground()
        }">
            <router-view />
        </div>
    </div>
</template>
<script setup lang="ts">
import { ref } from 'vue';
import { useSettingStore } from './store/settings'
const settingStore = useSettingStore()
window.electronAPI.sendMessage('启动成功');
const visibleBackgroundSetting = ref(false)
const toggleVisiable = () => {
    visibleBackgroundSetting.value = !visibleBackgroundSetting.value
}
const minimize = () => {
    window.electronAPI.windowAction('minimize')
}
const maximize = () => {
    window.electronAPI.windowAction('maximize')
}
const close = () => {
    window.electronAPI.windowAction('close')
}
const positiveChangeBackground = () => {
    return settingStore.backgroundColor
}
const toggleOnTop = () => {
    settingStore.onTop = !settingStore.onTop
    window.electronAPI.alwaysTop(settingStore.onTop);
}
const toggleSmaller = () => {
    settingStore.smaller = !settingStore.smaller
    if (settingStore.smaller) {
        window.electronAPI.setSize([400, 600])
    } else {
        window.electronAPI.sizeStore()
    }
}
</script>

<style lang="less">
div[App] {
    .window-action {
        background-color: black;
        color: #fff;

        .window-action-item {
            padding: 10px;
            cursor: pointer;
        }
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

    .content {
        position: relative;
        color: #fff;
        padding: 20px;
    }
}
</style>
