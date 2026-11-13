import { createApp, watch } from 'vue'
import 'element-plus/dist/index.css'
import './assets/styles/common.less';
import './assets/styles/base.less';
import './assets/styles/design-system.less';
import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import router from './router/index';
import App from './App.vue'
import * as ElementPlusIconsVue from '@element-plus/icons-vue'
import config from "../../tool-config";
import { installLiveRuntime } from './services/liveService';
import { useSettingsHikeStore } from './store/settingsHike';

// let  toolOldConfig = localStorage.getItem('tool-config')
// if(toolOldConfig) {
//   let oldConfig = JSON.parse(toolOldConfig)
// } else {
//   localStorage.clear()
//   localStorage.setItem('tool-config', JSON.stringify(config))
// }

const app = createApp(App)
for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, component)
}
const pinia = createPinia()
pinia.use(piniaPluginPersistedstate)

app.use(pinia)
// 所有窗口都同步子窗口尺寸，避免子窗口把内存里的旧值写回 localStorage 覆盖主窗口
const settingsHikeStore = useSettingsHikeStore(pinia)
window.electronAPI?.onChildWindowResized?.(({ pathName, width, height }) => {
    settingsHikeStore.setChildWindowSize(pathName, width, height)
})
// 常驻运行时只在主窗口安装：子窗口若也注册 windowSync 的 $subscribe，
// 它发出的 store 广播会被同窗口的接收 channel 收回并 $patch，
// 与主窗口广播交替覆盖，导致子窗口礼物/弹幕列表反复跳变。
if (!/^#\/Child\//.test(location.hash)) {
    installLiveRuntime(pinia)
}
app.use(router);
// 设计系统只作用于主窗口，独立子窗口保持原有样式
document.body.classList.add(/^#\/Child\//.test(location.hash) ? 'window-child' : 'window-main');
app.mount('#app');
