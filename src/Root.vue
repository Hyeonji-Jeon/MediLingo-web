<script setup lang="ts">
import { ref } from 'vue'
import { QHeader, QLayout, QPageContainer, QResizeObserver } from 'quasar'
import PrintQueue from './PrintQueue.vue'
import { usePrintQueueStore } from './stores/printQueue'
import './style.css'

const queue = usePrintQueueStore()
const headerHeight = ref(0)
const showLogout = !import.meta.env.DEV
</script>

<template>
  <QLayout class="workspace" view="hHh Lpr fFf" :style="{ '--site-header-height': headerHeight + 'px' }">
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
</template>
