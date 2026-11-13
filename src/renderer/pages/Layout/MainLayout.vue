<template>
    <div Main class="app-shell">
        <div class="view col overflow-y-h unselectable">
            <Title :windowActions="windowActions" :title="String(route.meta.title || '直播互动工具')" :style="{
                background: positiveChangeBackground()
            }"></Title>
            <div class="flex1 content overflow-y" :style="{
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
import { ref, watch } from 'vue';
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
    }

    .main-shell {
        min-height: 100%;
        align-items: stretch;
        gap: var(--ui-space-4);
        max-width: 1200px;
        margin: 0 auto;
    }

    .page-content {
        min-width: 0;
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
