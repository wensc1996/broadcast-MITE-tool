<template>
    <div Child>
        <Title></Title>
        <div class="flex1 content overflow-y" :style="{
            background: positiveChangeBackground()
        }">
            <router-view />
        </div>
    </div>
</template>
<script setup lang="ts">
import Title from '../../components/Title.vue'
import { useSettingStore } from '../../store/settings'
const settingStore = useSettingStore()
const positiveChangeBackground = () => {
    return settingStore.backgroundColor
}
</script>
<style lang="less">
div[Child]{
    .content {
        position: relative;
        color: #fff;
        padding: 20px;
    }
}
</style>