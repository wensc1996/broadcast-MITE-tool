<template>
    <div Child>
        <div class="view col overflow-y-h unselectable">
            <Title :windowActions="windowActions" title="" v-if="isShowTitle"></Title>
            <div class="flex1 content overflow-y" :style="{
                background: positiveChangeBackground()
            }">
                <router-view />
            </div>
        </div>
    </div>
</template>
<script setup lang="ts">
import { provide, ref, watch } from 'vue';
import Title from '../../components/Title.vue'
import { useSettingStore } from '../../store/settings'
import { useRoute } from 'vue-router';
import { useSettingsHikeStore } from '../../store/settingsHike';
const route = useRoute()
const settingsHikeStore  = useSettingsHikeStore()
const currentSettings = settingsHikeStore.getCurrentPathSetting(route)
const positiveChangeBackground = () => {
    return currentSettings.backgroundColor
}
const windowActions= ref<string[]>(['child', 'skin', 'close']);

watch(route, (route) => {
    document.title = route.meta.title as string ?? 'wensc-直播互动工具';
} ,{ immediate: true })
const isShowTitle = ref(true)

const toggleTitle = () => {
    isShowTitle.value = !isShowTitle.value
    console.log(isShowTitle.value)
}
provide('toggleTitle', toggleTitle)

</script>
<style lang="less">
div[Child]{
    .content {
        position: relative;
        color: #fff;
        padding: 10px;
    }
}
</style>