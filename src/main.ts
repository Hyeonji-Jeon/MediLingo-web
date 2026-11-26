import { defineRouter } from '#q-app/wrappers'
import { createRouter, createWebHistory } from 'vue-router'
import CardCreatePage from './App.vue'
import DashboardPage from './pages/DashboardPage.vue'
import MyCardsPage from './pages/MyCardsPage.vue'

export default defineRouter(() => createRouter({
  history: createWebHistory(),
  scrollBehavior: (_to, _from, savedPosition) => savedPosition ?? { top: 0 },
  routes: [
    { path: '/', component: DashboardPage },
    { path: '/cards/create', component: CardCreatePage },
    { path: '/cards', component: MyCardsPage },
  ],
}))
