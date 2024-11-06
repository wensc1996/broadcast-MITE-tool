import { createApp, watch } from 'vue'
import 'element-plus/dist/index.css'
import './assets/styles/common.less';
import './assets/styles/base.less';
import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import router from './router/index';
import App from './App.vue'
import * as ElementPlusIconsVue from '@element-plus/icons-vue'
import config from "../../tool-config";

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
app.use(router);
app.mount('#app');
