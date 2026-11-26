import { defineRouter } from '#q-app/wrappers'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'

export default defineRouter(() => createRouter({
  history: createWebHistory(),
  routes: [{ path: '/', component: App }],
}))
