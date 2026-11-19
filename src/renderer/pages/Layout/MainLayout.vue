<template>
    <div Main class="app-shell">
        <div class="view col overflow-y-h unselectable">
            <Title :windowActions="windowActions" :title="String(route.meta.title || '直播互动工具')" :style="{
                background: positiveChangeBackground()
            }"></Title>
            <div class="flex1 content" :style="{
                background: positiveChangeBackground()
            }">
                <div class="main-shell row">
                    <SideMenu v-if="route.name !== 'Login'" />
                    <main class="page-content flex1 overflow-y">
                        <router-view />
                    </main>
                </div>
            </div>
        </div>
    </div>
</template>
<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue';
import Title from '../../components/Title.vue'
import SideMenu from '../../components/SideMenu.vue'
import { useSettingsHikeStore } from '../../store/settingsHike'
import { useRoute } from 'vue-router';
const route = useRoute()
const settingsHikeStore = useSettingsHikeStore()
const currentSettings = settingsHikeStore.getCurrentPathSetting(route)
const positiveChangeBackground = () => {
    return currentSettings.backgroundColor
}

// 设计系统给 body 设了不透明的 var(--ui-bg)，会盖住标题栏设置的半透明色。
// 把主窗口背景设置同步到 body，透明色才能真正透出桌面（窗口已 transparent:true）。
const syncBodyBackground = () => {
    document.body.style.backgroundColor = positiveChangeBackground() || '';
};
onMounted(syncBodyBackground);
watch(() => currentSettings?.backgroundColor, syncBodyBackground);
onUnmounted(() => {
    document.body.style.backgroundColor = '';
});
const windowActions = ref<string[]>(['min', 'max', 'close', 'child']);
watch(route, (route) => {
    if (route.name == 'Login') {
        windowActions.value = ['min', 'max', 'close']
    } else {
        windowActions.value = ['main', 'min', 'max', 'skin', 'child', 'close']
    }
}, {
    immediate: true
})
</script>
<style lang="less">
div[Main] {
    .content {
        position: relative;
        color: var(--ui-text);
        padding: var(--ui-space-6);
        // flex item 允许被压缩到容器高度以内，自身不滚动，把滚动交给 .page-content
        min-height: 0;
        overflow: hidden;
        // 让 .main-shell 能继承到确定高度
        display: flex;
    }

    .main-shell {
        // 由 min-height 改为固定高度，向下传递确定高度，使 .page-content 的 overflow 生效
        height: 100%;
        flex: 1;
        min-width: 0;
        align-items: stretch;
        gap: var(--ui-space-4);
        max-width: 1200px;
        margin: 0 auto;
    }

    .page-content {
        min-width: 0;
        // flex item 默认 min-height:auto 会被内容撑开，这里置 0 才能出现内部滚动条
        min-height: 0;
        overflow-y: auto;
        // 只设 overflow-y 会让 overflow-x 被自动计算成 auto，导致横向滚动条和白色交叉角
        overflow-x: hidden;
        // 内容与滚动条之间留出间隙，避免紧挨
        padding-right: var(--ui-space-2);

        // 滚动条与交叉角跟随主题，避免默认的白色角落
        // 注意：不能设 scrollbar-color，Chromium 121+ 会因此让 ::-webkit-scrollbar 全部失效
        &::-webkit-scrollbar { width: 8px; height: 8px; }
        &::-webkit-scrollbar-thumb { background: var(--ui-border); border-radius: 3px; }
        &::-webkit-scrollbar-track { background: transparent; }
        &::-webkit-scrollbar-corner { background: transparent; }
    }
}

@media (max-width: 1024px) {
    div[Main] {
        .content { padding: var(--ui-space-4); }
        .main-shell { gap: var(--ui-space-3); }
    }
}

@media (max-width: 768px) {
    div[Main] .content { padding: var(--ui-space-2); }
}
</style>
