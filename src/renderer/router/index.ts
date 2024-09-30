import { createRouter, createWebHashHistory } from 'vue-router'
import Home from '../pages/Home.vue'
const routes = [
    {
        path: '/',
        redirect: '/Home'
    },
    {
        path: '/Home',
        name: 'Home',
        meta: {
            isInWhite: true
        },
        component: Home,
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