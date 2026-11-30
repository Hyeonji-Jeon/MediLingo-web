<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { QIcon } from 'quasar'
import CardFace, { type CardDetails } from '../CardFace.vue'
import { formatCardSpecs } from '../cardDisplay.mjs'
import { hasCardOverflow } from '../printOverflow'
import { useCardApiStore, type SavedCard, type SavedCardSummary } from '../stores/cardApi'
import { usePrintQueueStore } from '../stores/printQueue'

const api = useCardApiStore()
const queue = usePrintQueueStore()
const deleteOutline = 'M16 9v10H8V9h8m-1.5-6h-5l-1 1H5v2h14V4h-3.5l-1-1zM18 7H6v12c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7z'
const cards = ref<SavedCardSummary[]>([])
const selected = ref<SavedCard>()
const keyword = ref('')
const listStatus = ref('')
const detailStatus = ref('')
const loading = ref(false)
const deletingId = ref<number>()
const preview = ref<HTMLElement>()
let listRequest: AbortController | undefined
let detailRequest: AbortController | undefined
const requestedCardId = ref<number>()

const selectedTemplate = computed(() => api.templates.find(item => item.templateId === selected.value?.templateId))
const cardPreview = computed<CardDetails | undefined>(() => {
  const card = selected.value
  if (!card) return
  const price = formatPrice(card.price)
  const specs = formatCardSpecs(card.quantity ?? '', card.capacity ?? '', price)
  return {
    name: card.mediName,
    emphasis: '',
    price,
    specs,
    discount: typeof card.discountPrice === 'number'
      ? { prefix: specs.slice(0, -price.length), regular: price, sale: formatPrice(card.discountPrice) }
      : undefined,
  }
})
const descriptions = computed(() => {
  const card = selected.value
  if (!card) return []
  const tags = ['en', 'zh-Hans', 'ja']
  return [
    ...(card.koDisplayYn === 0 ? [] : [{ language: 'ko', text: card.descriptionKo }]),
    ...tags.map((language, code) => ({
      language,
      text: card.translations.find(item => item.languageCode === code && item.displayYn !== 0)?.description ?? '',
    })),
  ].filter(({ text }) => text.trim())
})

function formatPrice(price: number) {
  return '₩' + price.toLocaleString('ko-KR')
}

function formatDate(timestamp: number) {
  return new Date(timestamp * 1000).toLocaleDateString('ko-KR')
}

async function search() {
  listRequest?.abort()
  const request = new AbortController()
  listRequest = request
  loading.value = true
  listStatus.value = ''
  try {
    const result = await api.listCards(keyword.value.trim(), request.signal)
    if (!request.signal.aborted) cards.value = result
  } catch (error) {
    if (!request.signal.aborted) listStatus.value = error instanceof Error ? error.message : '카드 목록을 불러오지 못했습니다.'
  } finally {
    if (listRequest === request) loading.value = false
  }
}

async function openCard(id: number) {
  if (deletingId.value === id) return
  detailRequest?.abort()
  const request = new AbortController()
  detailRequest = request
  requestedCardId.value = id
  selected.value = undefined
  detailStatus.value = '카드 상세를 불러오는 중입니다.'
  try {
    const result = await api.getCard(id, request.signal)
    if (!request.signal.aborted) {
      selected.value = result
      detailStatus.value = ''
    }
  } catch (error) {
    if (!request.signal.aborted) detailStatus.value = error instanceof Error ? error.message : '카드를 불러오지 못했습니다.'
  }
}

function closeCard() {
  detailRequest?.abort()
  requestedCardId.value = undefined
  selected.value = undefined
  detailStatus.value = ''
}

async function deleteCard(id: number) {
  if (deletingId.value !== undefined || !window.confirm('이 카드를 삭제할까요?')) return
  deletingId.value = id
  try {
    await api.deleteCard(id)
    if (requestedCardId.value === id) closeCard()
    await search()
  } catch (error) {
    listStatus.value = error instanceof Error ? error.message : '카드를 삭제하지 못했습니다.'
  } finally {
    deletingId.value = undefined
  }
}

function addToPrint() {
  const card = selected.value
  if (!card || !cardPreview.value || !selectedTemplate.value) return
  if (hasCardOverflow(preview.value)) {
    detailStatus.value = '카드에 내용이 다 들어가지 않습니다. 카드 수정에서 규격을 늘려 주세요.'
    return
  }
  const added = queue.add({
    card: cardPreview.value, design: selectedTemplate.value.templateKey ?? 'print-monochrome',
    width: card.width, height: card.height, front: descriptions.value, back: [],
  }, false)
  detailStatus.value = added ? '인쇄 목록에 추가했습니다.' : '양면 카드와 단면 카드는 각각 인쇄해 주세요.'
}

onMounted(() => {
  void search()
  void api.loadTemplates()
})
onBeforeUnmount(() => {
  listRequest?.abort()
  detailRequest?.abort()
})
</script>

<template>
  <main class="saved-cards-layout" :class="{ 'has-card-detail': requestedCardId !== undefined }">
    <section class="panel">
      <div class="footer-row">
        <h1 class="page-title">내 카드</h1>
        <RouterLink class="button" to="/cards/create">새 카드 제작</RouterLink>
      </div>
      <form class="saved-card-search" @submit.prevent="search">
        <label>약품명 검색 <input v-model="keyword" type="search" maxlength="100"></label>
        <button type="submit" :disabled="loading">검색</button>
      </form>
      <p v-if="loading" role="status">카드를 불러오는 중입니다.</p>
      <p v-else-if="listStatus" class="notice" role="status">{{ listStatus }}</p>
      <p v-else-if="!cards.length">등록된 카드가 없습니다.</p>
      <div v-if="cards.length" class="saved-cards-list">
        <table class="saved-cards-table">
          <thead>
            <tr>
              <th scope="col">약품명</th>
              <th scope="col">가격</th>
              <th scope="col">등록일</th>
              <th scope="col" aria-label="카드 관리"></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="card in cards" :key="card.cardId" @click="openCard(card.cardId)">
              <td>
                <button type="button" class="saved-card-name" @click.stop="openCard(card.cardId)">{{ card.mediName }}</button>
              </td>
              <td>{{ formatPrice(card.price) }}</td>
              <td>{{ formatDate(card.regAt) }}</td>
              <td><button type="button" class="saved-card-icon-button" :disabled="deletingId !== undefined"
                :aria-label="card.mediName + ' 삭제'" title="삭제" @click.stop="deleteCard(card.cardId)">
                <QIcon :name="deleteOutline" size="20px" aria-hidden="true" />
              </button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
    <aside v-if="requestedCardId !== undefined" class="panel saved-card-detail" aria-labelledby="saved-card-detail-title">
      <div class="footer-row saved-card-detail-header">
        <h2 id="saved-card-detail-title">카드 상세</h2>
        <button type="button" class="saved-card-icon-button saved-card-close" aria-label="카드 상세 닫기" @click="closeCard">×</button>
      </div>
      <template v-if="selected && cardPreview">
      <p>{{ selected.width }} × {{ selected.height }}mm · {{ selectedTemplate?.templateName ?? '비활성 디자인' }}</p>
      <div ref="preview" class="saved-card-preview">
        <div :style="{ width: selected.width + 'mm', height: selected.height + 'mm' }">
          <CardFace :card="cardPreview" :design="selectedTemplate?.templateKey ?? 'print-monochrome'" :descriptions="descriptions" />
        </div>
      </div>
      <p v-if="!selectedTemplate" class="notice">인쇄하려면 카드 수정에서 활성 디자인을 선택하세요.</p>
      <div class="footer-row">
        <RouterLink class="button" :to="{ name: 'card-edit', params: { id: selected.cardId } }">카드 수정</RouterLink>
        <button type="button" :disabled="!selectedTemplate" @click="addToPrint">검토 확인 및 인쇄 목록에 추가</button>
      </div>
      </template>
      <p class="notice" role="status">{{ detailStatus }}</p>
    </aside>
  </main>
</template>
