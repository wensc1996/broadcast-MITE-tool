<template>
  <div class="view col" App>
    <div class="row ai-c window-action jc-sb drag">
      <div class="left"></div>
      <div class="right no-drag">
        <el-icon color="#fff" @click="minimize" class="window-action-item"><Minus  /></el-icon>
        <el-icon color="#fff" @click="maximize" class="window-action-item"><FullScreen /></el-icon>
        <el-icon color="#fff" @click="close" class="window-action-item"><Close /></el-icon>
      </div>
    </div>
    <div style="position: relative;" class="flex1">
      <router-view/>
    </div>
  </div>
</template>
<script setup lang="ts">
window.electronAPI.sendMessage('Hello from App.vue!');
const minimize = () => {
  window.electronAPI.windowAction('minimize')
}
const maximize = () =>  {
  window.electronAPI.windowAction('maximize')
}

const close = () => {
  window.electronAPI.windowAction('close')
}
</script>

<style  lang="less">
div[App]{
  .window-action{
    background-color: black;
    .window-action-item{
      padding: 10px 10px;
      cursor: pointer;
    }
  }
  
}
</style>
