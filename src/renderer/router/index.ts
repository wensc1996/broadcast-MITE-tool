import { createRouter, createWebHashHistory } from 'vue-router'
import Home from '../pages/Home.vue'
import Login from '../pages/login/Index.vue'
const routes = [
    {
        path: '/',
        redirect: '/Login'
    },
    {
        path: '/Home',
        name: 'Home',
        meta: {
            isInWhite: true
        },
        component: Home,
    },
    {
        path: '/Login',
        name: 'Login',
        meta: {
            isInWhite: true
        },
        component: Login,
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