<template>
    <div Main>
        <div class="view col overflow-y-h unselectable">
            <Title :windowActions="windowActions"></Title>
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
import { useSettingStore } from '../../store/settings'
import { useRoute } from 'vue-router';
const route = useRoute()
const settingStore = useSettingStore()
const positiveChangeBackground = () => {
    return settingStore.backgroundColor
}
const windowActions= ref<string[]>([]);
provide('windowActions', windowActions);
watch(route, (route)  => {
    if(route.name == 'Login') {
        windowActions.value = ['min', 'max', 'close']
    } else {
        windowActions.value = ['main','min', 'max', 'close']
    }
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