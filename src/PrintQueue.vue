<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { QDialog, QDrawer } from 'quasar'
import PrintSheet from './PrintSheet.vue'
import FittedPrintSheet from './FittedPrintSheet.vue'
import { hasCardOverflow } from './printOverflow'
import { usePrintQueueStore } from './stores/printQueue'

const queue = usePrintQueueStore()
const { drawerOpen, items, duplex, valid, pages } = storeToRefs(queue)
const pageIndex = ref(0)
const activePage = computed(() => Math.min(pageIndex.value, Math.max(0, pages.value.length - 1)))
const currentPage = computed(() => pages.value[activePage.value])
const fullPreview = ref(false)
const printStatus = ref('')
const printing = ref(false)
const printArea = ref<HTMLElement>()

function openFullPreview() {
  printStatus.value = ''
  fullPreview.value = true
}

async function printCards() {
  if (!valid.value || printing.value) return
  printStatus.value = ''
  printing.value = true
  const finishPrint = () => { printing.value = false }
  try {
    await nextTick()
    await document.fonts.ready
    if (!valid.value || hasCardOverflow(printArea.value)) {
      printStatus.value = '수량과 카드 크기를 확인하세요. 내용이 잘리는 카드는 규격을 늘려 다시 추가해 주세요.'
      finishPrint()
      return
    }
    window.addEventListener('afterprint', finishPrint, { once: true })
    window.print()
  } catch {
    window.removeEventListener('afterprint', finishPrint)
    finishPrint()
    printStatus.value = '인쇄 창을 열지 못했습니다. 다시 시도해 주세요.'
  }
}
</script>

<template>
  <QDrawer v-model="drawerOpen" side="right" overlay bordered :width="720">
    <section id="print-queue" class="queue-drawer" aria-label="인쇄목록">
      <header class="footer-row">
        <h2>인쇄목록</h2>
      </header>
      <p v-if="!items.length">인쇄목록이 비어 있습니다.</p>
      <template v-else>
        <div v-for="item in items" :key="item.id" class="queue-row">
          <span>
            {{ item.card.name }} · {{ item.width }} × {{ item.height }}mm
            <small v-if="item.card.discount" class="queue-discount">{{ item.card.discount.prefix }}<s class="discount-original">{{ item.card.discount.regular }}</s> <span class="discount-arrow">→</span> <strong class="discount-price">{{ item.card.discount.sale }}</strong></small>
          </span>
          <label>수량 <input v-model.number="item.quantity" type="number" min="1" step="1"></label>
          <button type="button" @click="queue.remove(item.id)">제거</button>
        </div>
        <p v-if="!valid" class="notice">수량은 1 이상의 정수로 입력하세요.</p>
        <div v-if="currentPage" class="sheet-preview">
          <div class="pager">
            <button type="button" :disabled="activePage === 0" @click="pageIndex = activePage - 1">이전</button>
            <span>{{ activePage + 1 }} / {{ pages.length }} · {{ currentPage.back ? '뒷면' : '앞면' }}</span>
            <button type="button" :disabled="activePage >= pages.length - 1" @click="pageIndex = activePage + 1">다음</button>
          </div>
          <div class="paper-preview">
            <FittedPrintSheet :sheet="currentPage.sheet" :back="currentPage.back" />
          </div>
        </div>
      </template>
      <footer class="footer-row queue-actions">
        <button type="button" @click="drawerOpen = false">계속 제작하기</button>
        <button type="button" class="button" :disabled="!valid" @click="openFullPreview">인쇄</button>
      </footer>
    </section>
  </QDrawer>

  <QDialog v-model="fullPreview">
    <section class="print-dialog panel" aria-labelledby="print-preview-title">
      <header class="footer-row">
        <h2 id="print-preview-title">A4 전체 미리보기</h2>
        <button type="button" @click="fullPreview = false">닫기</button>
      </header>
      <p>A4 세로 · 실제 크기(100%) · 머리글과 바닥글 끄기<span v-if="duplex"> · 양면 긴 쪽 넘김</span></p>
      <div class="paper-preview full-sheet-scroll">
        <div v-for="(page, index) in pages" :key="index">
          <p>{{ index + 1 }} / {{ pages.length }} · {{ page.back ? '뒷면' : '앞면' }}</p>
          <FittedPrintSheet :sheet="page.sheet" :back="page.back" />
        </div>
      </div>
      <p class="notice" role="status">{{ printStatus }}</p>
      <button type="button" class="button" :disabled="!valid || printing" @click="printCards">최종 인쇄</button>
    </section>
  </QDialog>

  <Teleport to="body">
    <div v-if="printing && valid" ref="printArea" class="print-area" aria-hidden="true">
      <PrintSheet v-for="(page, index) in pages" :key="index" :sheet="page.sheet" :back="page.back" />
    </div>
  </Teleport>
</template>
