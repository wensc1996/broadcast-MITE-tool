import { createApp } from 'vue'
import 'element-plus/dist/index.css'
import './assets/styles/common.less';
import './assets/styles/base.less';
import { createPinia } from 'pinia'
import router from './router/index';
import App from './App.vue'
import * as ElementPlusIconsVue from '@element-plus/icons-vue'

const app = createApp(App)
for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, component)
}
const pinia = createPinia()
app.use(pinia)
app.use(router);
app.mount('#app');
