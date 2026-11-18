import { createRouter, createWebHashHistory } from 'vue-router'
import Home from '../pages/Home/index.vue'
import TriggerPage from '../pages/Home/TriggerPage.vue'
import OvertimePage from '../pages/Home/OvertimePage.vue'
import SongRequestPage from '../pages/Home/SongRequestPage.vue'
import Login from '../pages/Login/index.vue'
import ChatList from '../pages/ChildWindow/ChatList/index.vue'
import GameTriggerWindow from '../pages/ChildWindow/GameTriggerWindow/index.vue'
import OvertimeWindow from '../pages/ChildWindow/OvertimeWindow/index.vue'
import SongRequestWindow from '../pages/ChildWindow/SongRequestWindow/index.vue'
import MainLayout from '../pages/Layout/MainLayout.vue'
import ChildLayout from '../pages/Layout/ChildLayout.vue'
const routes = [
    {
        path: '/',
        redirect: '/Main/Login'
    },
    {
        path: '/Main',
        name: 'Main',
        meta: {
            isInWhite: true
        },
        component: MainLayout,
        children: [
            {
            path: 'Home',
            name: 'Home',
            meta: {
                isInWhite: true
            },
            component: Home,
        }, 
        {
            path: 'Trigger',
            name: 'Trigger',
            meta: {
                isInWhite: true
            },
            component: TriggerPage,
        },
        {
            path: 'Overtime',
            name: 'Overtime',
            meta: {
                isInWhite: true
            },
            component: OvertimePage,
        },
        {
            path: 'SongRequest',
            name: 'SongRequest',
            meta: {
                isInWhite: true
            },
            component: SongRequestPage,
        },
        {
            path: 'Login',
            name: 'Login',
            meta: {
                isInWhite: true
            },
            component: Login,
        }]
    },
    {
        path: '/Child',
        name: 'Child',
        meta: {
            isInWhite: true
        },
        component: ChildLayout,
        children: [{
            path: 'ChatList',
            name: 'ChatList',
            meta: {
                title: '直播间',
                isInWhite: true
            },
            component: ChatList,
        },  {
            path: 'GameTriggerWindow',
            name: 'GameTriggerWindow',
            meta: {
                title: '礼物关联',
                isInWhite: true
            },
            component: GameTriggerWindow,
        },  {
            path: 'OvertimeWindow',
            name: 'OvertimeWindow',
            meta: {
                title: '加班触发',
                isInWhite: true
            },
            component: OvertimeWindow,
        },  {
            path: 'SongRequestWindow',
            name: 'SongRequestWindow',
            meta: {
                title: '在线点歌',
                isInWhite: true
            },
            component: SongRequestWindow,
        }]
    },
]

const router = createRouter({
  history: createWebHashHistory(), 
  routes
})

// router.beforeEach((to, form, next) => {
//   if (to.meta.title) {
//     document.title = to.meta.title
//   }
//   next()
// })

export default router