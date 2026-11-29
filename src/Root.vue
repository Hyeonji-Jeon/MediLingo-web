<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { QHeader, QLayout, QPageContainer, QResizeObserver } from 'quasar'
import PrintQueue from './PrintQueue.vue'
import { usePrintQueueStore } from './stores/printQueue'
import { useAuthStore } from './stores/auth'
import './style.css'

const queue = usePrintQueueStore()
const headerHeight = ref(0)
const showLogout = !import.meta.env.DEV
const auth = useAuthStore()
const route = useRoute()
const showWorkspace = computed(() =>
  !showLogout || (auth.status === 'authenticated' && route.matched.length > 0))
const reload = () => window.location.reload()
</script>

<template>
  <QLayout v-if="showWorkspace" class="workspace" view="hHh Lpr fFf" :style="{ '--site-header-height': headerHeight + 'px' }">
    <QHeader class="site-header">
      <QResizeObserver @resize="headerHeight = $event.height" />
      <header class="top">
        <RouterLink class="site-logo" to="/">
          <span class="site-logo-mark" aria-hidden="true"></span>
          <span>Medi<span class="site-logo-accent">Lingo</span></span>
        </RouterLink>
        <nav aria-label="주 메뉴">
          <RouterLink to="/" active-class="nav-active">대시보드</RouterLink>
          <RouterLink to="/cards/create" active-class="nav-active">카드 제작</RouterLink>
          <RouterLink to="/cards" exact-active-class="nav-active" active-class="">내 카드</RouterLink>
          <a v-if="showLogout" href="/logout">로그아웃</a>
        </nav>
        <button type="button" class="queue-trigger" :aria-expanded="queue.drawerOpen" aria-controls="print-queue"
          @click="queue.drawerOpen = !queue.drawerOpen">
          인쇄목록 <span class="queue-count">{{ queue.count }}</span>
        </button>
      </header>
    </QHeader>
    <QPageContainer>
      <RouterView v-slot="{ Component }">
        <KeepAlive include="CardCreatePage">
          <component :is="Component" :key="$route.name" />
        </KeepAlive>
      </RouterView>
    </QPageContainer>
    <PrintQueue />
  </QLayout>
  <main v-else class="auth-loading" role="status" :aria-busy="auth.status === 'pending' || auth.status === 'authenticated'">
    <template v-if="auth.status === 'unavailable'">
      <p>로그인 상태를 확인할 수 없습니다.</p>
      <button type="button" class="queue-trigger" @click="reload">다시 시도</button>
    </template>
    <p v-else>{{ auth.status === 'anonymous' ? '로그인 화면으로 이동하고 있습니다.' : '로그인 상태를 확인하고 있습니다.' }}</p>
  </main>
</template>

<style scoped>
.auth-loading {
  min-height: 100vh;
  display: grid;
  align-content: center;
  justify-items: center;
  padding: 1rem;
  text-align: center;
}
</style>
