import { defineRouter } from '#q-app/wrappers'
import { createRouter, createWebHistory } from 'vue-router'
import CardCreatePage from './App.vue'
import DashboardPage from './pages/DashboardPage.vue'
import MyCardsPage from './pages/MyCardsPage.vue'
import NotFoundPage from './pages/NotFoundPage.vue'
import { useAuthStore } from './stores/auth'

export default defineRouter(({ store }) => {
  const router = createRouter({
    history: createWebHistory(),
    scrollBehavior: (_to, _from, savedPosition) => savedPosition ?? { top: 0 },
    routes: [
      { path: '/', name: 'dashboard', component: DashboardPage },
      { path: '/cards/create', name: 'card-create', component: CardCreatePage },
      { path: '/cards/:id(\\d+)/edit', name: 'card-edit', component: CardCreatePage, props: route => ({ cardId: Number(route.params.id) }) },
      { path: '/cards', name: 'cards', component: MyCardsPage },
      { path: '/:pathMatch(.*)*', name: 'not-found', component: NotFoundPage },
    ],
  })
  if (import.meta.env.PROD) {
    const auth = useAuthStore(store)
    router.beforeEach(auth.authorizeNavigation)
  }
  return router
})
