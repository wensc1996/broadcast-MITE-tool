<template>
    <div Main>
        <div class="view col overflow-y-h unselectable">
            <Title :windowActions="windowActions" :style="{
                background: positiveChangeBackground()
            }"></Title>
            <div class="flex1 content overflow-y" :style="{
                background: positiveChangeBackground()
            }">
                <router-view />
            </div>
        </div>
    </div>
</template>
<script setup lang="ts">
import { provide, ref, watch, watchEffect } from 'vue';
import Title from '../../components/Title.vue'
import { useSettingsHikeStore } from '../../store/settingsHike'
import { useRoute } from 'vue-router';
const route = useRoute()
const settingsHikeStore  = useSettingsHikeStore()
const currentSettings = settingsHikeStore.getCurrentPathSetting(route)
const positiveChangeBackground = () => {
    return currentSettings.backgroundColor
}
const windowActions= ref<string[]>(['min', 'max', 'close', 'child']);
watch(route, (route)  => {
    if(route.name == 'Login') {
        windowActions.value = ['min', 'max', 'close']
    } else {
        windowActions.value = ['main','min', 'max',  'skin', 'child', 'close']
    }
}, {
    immediate: true
})

</script>
<style lang="less">
div[Main]{
    .content {
        position: relative;
        color: #fff;
        padding: 20px;
    }
}
</style>