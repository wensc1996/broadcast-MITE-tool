import { createRouter, createWebHashHistory } from 'vue-router'
import Home from '../pages/Home/index.vue'
import Login from '../pages/Login/index.vue'
import ChatList from '../pages/ChatList/index.vue'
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
                isInWhite: true
            },
            component: ChatList,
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