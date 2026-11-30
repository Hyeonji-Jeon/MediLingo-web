<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useCardApiStore } from './stores/cardApi'
import CardFace from './CardFace.vue'
import AutoGrowTextarea from './AutoGrowTextarea.vue'
import { hasCardOverflow } from './printOverflow'
import { usePrintQueueStore } from './stores/printQueue'
import { formatCardSpecs } from './cardDisplay.mjs'
import { validSize } from './print.mjs'

defineOptions({ name: 'CardCreatePage' })
const props = defineProps<{ cardId?: number }>()

const languages = [
  { label: '영어', tag: 'en' },
  { label: '중국어 간체', tag: 'zh-Hans' },
  { label: '일본어', tag: 'ja' },
]
const languageOptions = [{ label: '한국어', tag: 'ko' }, ...languages]
const cardApi = useCardApiStore()
const queue = usePrintQueueStore()
const { templates, templateStatus, translating: busy } = storeToRefs(cardApi)
const cardSettings = reactive({ templateId: undefined as number | undefined, width: 90, height: 65, duplex: false })
const cardInfo = reactive({ name: '', quantity: '', capacity: '', price: '' as number | '', emphasis: '', description: '' })
const applyDiscount = ref(false)
const discountPrice = ref<number | ''>('')
const displaySettings = reactive({
  languageTags: languageOptions.map(({ tag }) => tag),
})
const translations = ref(['', '', ''])
const translationStatus = ref('')
const saveStatus = ref('')
const saveBusy = ref(false)
const editReady = ref(!props.cardId)
const savedCategory = ref<string | null>(null)
const draftStatus = ref('')
const previewArea = ref<HTMLElement>()
const previewWidth = ref(0)
const viewportHeight = ref(window.innerHeight)
const previewOverflow = ref(false)
let translationRequest: AbortController | undefined

const source = computed(() => cardInfo.description.trim())
const validPrice = computed(() => cardInfo.price === '' || (
  Number.isInteger(cardInfo.price) && cardInfo.price >= 0 && cardInfo.price <= 2147483647
))
const formattedPrice = computed(() =>
  cardInfo.price !== '' && validPrice.value ? '₩' + cardInfo.price.toLocaleString('ko-KR') : '')
const discountIssue = computed(() => {
  if (!applyDiscount.value) return ''
  if (!validPrice.value || cardInfo.price === '') return '할인 가격을 적용하려면 정상 가격을 먼저 입력하세요.'
  if (typeof discountPrice.value !== 'number' || !Number.isInteger(discountPrice.value) || discountPrice.value < 0) {
    return '할인 가격을 0원 이상의 정수로 입력하세요.'
  }
  if (discountPrice.value >= cardInfo.price) return '할인 가격은 정상 가격보다 작아야 합니다.'
  return ''
})
const sourceLength = computed(() => [...source.value].length)
const selectedTemplate = computed(() => templates.value.find(item => item.templateId === cardSettings.templateId))
const design = computed(() => selectedTemplate.value?.templateKey ?? 'print-monochrome')
const canPreview = computed(() => validSize(cardSettings.width, cardSettings.height))
const draftCard = computed(() => {
  const specs = formatCardSpecs(cardInfo.quantity, cardInfo.capacity, formattedPrice.value)
  return {
    name: cardInfo.name,
    emphasis: cardInfo.emphasis.trim(),
    specs,
    price: formattedPrice.value,
    discount: applyDiscount.value && !discountIssue.value && typeof discountPrice.value === 'number'
      ? {
        prefix: specs.slice(0, -formattedPrice.value.length),
        regular: formattedPrice.value,
        sale: '₩' + discountPrice.value.toLocaleString('ko-KR'),
      }
      : undefined,
  }
})
const visibleTranslations = computed(() => languages.map(({ tag, label }, code) => ({
  language: tag, label, text: translations.value[code],
})).filter(({ language }) => displaySettings.languageTags.includes(language)))
const visibleDescriptions = computed(() => [
  ...(displaySettings.languageTags.includes('ko') ? [{ language: 'ko', text: source.value }] : []),
  ...visibleTranslations.value,
].filter(({ text }) => text.trim()))
const draftFaces = computed(() => cardSettings.duplex
  ? [visibleDescriptions.value.slice(0, 1), visibleDescriptions.value.slice(1)]
  : [visibleDescriptions.value])
const reviewLanguages = computed(() => visibleTranslations.value.filter(({ text }) => text.trim())
  .map(({ label }) => label).join('·'))
const printDraftIssue = computed(() => {
  if (!editReady.value) return '저장된 카드 정보를 먼저 불러와야 합니다.'
  if (!selectedTemplate.value) return '인쇄하려면 디자인을 선택하세요.'
  if (!cardInfo.name.trim()) return '인쇄하려면 약품명을 입력하세요.'
  if (sourceLength.value > 500) return '한국어 설명을 500자 이내로 입력하세요.'
  if (!validPrice.value || !canPreview.value) return '가격과 카드 규격을 확인하세요.'
  return discountIssue.value
})
const draftStyle = computed(() => ({ width: cardSettings.width + 'mm', height: cardSettings.height + 'mm' }))
watch(() => props.cardId, async (id, _, onCleanup) => {
  if (!id) return
  const request = new AbortController()
  onCleanup(() => request.abort())
  sourceChanged()
  editReady.value = false
  saveStatus.value = '카드를 불러오는 중입니다.'
  try {
    const card = await cardApi.getCard(id, request.signal)
    if (request.signal.aborted) return
    Object.assign(cardSettings, { templateId: card.templateId, width: card.width, height: card.height, duplex: false })
    Object.assign(cardInfo, { name: card.mediName, capacity: card.capacity ?? '', price: card.price,
      description: card.descriptionKo, quantity: card.quantity ?? '', emphasis: '' })
    discountPrice.value = card.discountPrice ?? ''
    applyDiscount.value = discountPrice.value !== ''
    displaySettings.languageTags = [...(card.koDisplayYn === 0 ? [] : ['ko']), ...languages.filter((_, code) =>
      card.translations.find(item => item.languageCode === code)?.displayYn !== 0).map(({ tag }) => tag)]
    translations.value = languages.map((_, code) =>
      card.translations.find(item => item.languageCode === code)?.description ?? '')
    savedCategory.value = card.category
    editReady.value = true
    saveStatus.value = ''
  } catch (error) {
    if (!request.signal.aborted) saveStatus.value = error instanceof Error ? error.message : '카드를 불러오지 못했습니다.'
  }
}, { immediate: true })

async function saveCard() {
  const templateId = cardSettings.templateId
  if (saveBusy.value || busy.value || !editReady.value) return
  if (!templateId || !cardInfo.name.trim() || !canPreview.value || sourceLength.value > 500) {
    saveStatus.value = '저장하려면 디자인, 약품명, 규격과 설명 길이를 확인하세요.'
    return
  }
  if (!validPrice.value || cardInfo.price === '') {
    saveStatus.value = '카드를 저장하려면 정상 가격을 입력하세요.'
    return
  }
  if (discountIssue.value) {
    saveStatus.value = discountIssue.value
    return
  }
  const id = props.cardId
  saveBusy.value = true
  saveStatus.value = ''
  try {
    await cardApi.saveCard({
      templateId, mediName: cardInfo.name, category: savedCategory.value,
      quantity: cardInfo.quantity.trim() || null, capacity: cardInfo.capacity.trim() || null,
      price: cardInfo.price, discountPrice: applyDiscount.value && discountPrice.value !== '' ? discountPrice.value : null,
      descriptionKo: source.value,
      koDisplayYn: displaySettings.languageTags.includes('ko') ? 1 : 0,
      width: cardSettings.width, height: cardSettings.height,
      translations: translations.value.flatMap((description, languageCode) =>
        description.trim() ? [{
          description,
          languageCode,
          displayYn: displaySettings.languageTags.includes(languages[languageCode].tag) ? 1 : 0,
        }] : []),
    }, id)
    if (props.cardId === id) saveStatus.value = id ? '카드를 수정했습니다.' : '내 카드에 저장했습니다.'
  } catch (error) {
    if (props.cardId === id) saveStatus.value = error instanceof Error ? error.message : '카드를 저장하지 못했습니다.'
  } finally {
    saveBusy.value = false
  }
}
const previewGap = 12
const previewScale = computed(() => {
  const widthPx = cardSettings.width * 96 / 25.4
  const heightPx = cardSettings.height * 96 / 25.4
  const faceCount = draftFaces.value.length
  const widthPerFace = (previewWidth.value - previewGap * (faceCount - 1)) / faceCount
  const heightBudget = Math.max(90, viewportHeight.value - 285)
  return Math.max(0, Math.min(1, widthPerFace / widthPx, heightBudget / heightPx))
})
const previewFrameStyle = computed(() => ({
  width: cardSettings.width * previewScale.value + 'mm',
  height: cardSettings.height * previewScale.value + 'mm',
}))

function measureViewport() {
  viewportHeight.value = window.innerHeight
}

watch(previewArea, (area, _, onCleanup) => {
  if (!area) return
  previewWidth.value = area.clientWidth
  const observer = new ResizeObserver(([entry]) => {
    previewWidth.value = entry.contentRect.width
  })
  observer.observe(area)
  onCleanup(() => observer.disconnect())
})

async function loadTemplates() {
  await cardApi.loadTemplates()
  cardSettings.templateId ??= templates.value[0]?.templateId
}
onMounted(() => {
  void loadTemplates()
  void document.fonts.ready.then(checkPreviewOverflow)
  window.addEventListener('resize', measureViewport)
})
onBeforeUnmount(() => window.removeEventListener('resize', measureViewport))
onActivated(checkPreviewOverflow)

function sourceChanged() {
  translationRequest?.abort()
  translations.value = ['', '', '']
  translationStatus.value = ''
}

async function translate() {
  if (busy.value || !source.value || sourceLength.value > 500) return
  const request = new AbortController()
  translationRequest = request
  translationStatus.value = '번역 중입니다.'
  try {
    const results = await cardApi.translate(source.value, request.signal)
    if (request.signal.aborted) return
    translations.value = languages.map((_, code) =>
      results.find(item => item.languageCode === code)?.description ?? '')
    translationStatus.value = '번역이 완료되었습니다.'
  } catch (error) {
    if (!request.signal.aborted) {
      translationStatus.value = error instanceof Error ? error.message : '번역 요청에 실패했습니다.'
    }
  } finally {
    if (translationRequest === request) translationRequest = undefined
  }
}

function checkPreviewOverflow() {
  previewOverflow.value = hasCardOverflow(previewArea.value)
}

watch([design, draftCard, draftFaces, draftStyle, previewArea], () => {
  draftStatus.value = ''
  checkPreviewOverflow()
}, { flush: 'post' })

function confirmReviewAndAddToPrint() {
  draftStatus.value = ''
  if (printDraftIssue.value) return
  checkPreviewOverflow()
  if (previewOverflow.value) return
  const added = queue.add({
    card: draftCard.value, design: design.value,
    width: cardSettings.width, height: cardSettings.height,
    front: draftFaces.value[0], back: draftFaces.value[1] ?? [],
  }, cardSettings.duplex)
  draftStatus.value = added ? '인쇄 목록에 추가했습니다.' : '단면과 양면 카드는 각각 인쇄해 주세요.'
}
</script>

<template>
  <main id="editor">
    <h1 class="page-title">{{ cardId ? '카드 수정' : '카드 제작' }}</h1>
    <div class="create-grid">
      <div>
        <section class="panel">
          <h2>약품 정보</h2>
          <label>약품명 (필수)<AutoGrowTextarea v-model="cardInfo.name" maxlength="100" @update:model-value="sourceChanged" /></label>
          <div class="row">
            <label>수량 <input v-model="cardInfo.quantity" maxlength="100" placeholder="예: 1ea"></label>
            <label>용량·규격 <input v-model="cardInfo.capacity" maxlength="100" placeholder="예: 10mL"></label>
            <label>가격 (원) <input v-model.number="cardInfo.price" type="number" min="0" max="2147483647" step="1"></label>
            <label :class="{ 'discount-inactive': !applyDiscount }">할인 가격 (원)
              <input v-model.number="discountPrice" type="number" min="0" step="1" :disabled="!applyDiscount"
                :aria-invalid="Boolean(discountIssue)" aria-describedby="discount-price-message">
            </label>
          </div>            
          <label class="discount-toggle"><input type="checkbox" v-model="applyDiscount">할인 가격 적용</label>
          <p id="discount-price-message" class="notice" role="status">{{ discountIssue }}</p>
          <p v-if="!validPrice" class="notice">가격은 0~2,147,483,647 사이의 정수로 입력하세요.</p>
          <label>설명 <textarea v-model="cardInfo.description" rows="3" @input="sourceChanged"></textarea></label>
          <div class="footer-row">
            <span :class="{ notice: sourceLength > 500 }"> {{ sourceLength }} / 500자</span>
            <button class="button" :disabled="busy || !source || sourceLength > 500" @click="translate">자동 번역</button>
          </div>
          <p class="notice" role="status">{{ translationStatus }}</p>
        </section>
        <section class="panel">
          <h2>번역 검토</h2>
          <div class="languages">
            <div v-for="(language, code) in languages" :key="code">
              <label>{{ language.label }}
                <textarea v-model="translations[code]" rows="3" :lang="language.tag" :disabled="busy"></textarea>
              </label>
            </div>
          </div>
        </section>
      </div>
      
      <aside class="panel sticky-preview">
      <div>
        <h2>카드 미리보기</h2>
          <label>디자인
            <select v-model="cardSettings.templateId" :disabled="!templates.length">
              <option v-for="template in templates" :key="template.templateId" :value="template.templateId">
                {{ template.templateName }}
              </option>
            </select>
          </label>
          <div v-if="templateStatus" class="notice">{{ templateStatus }}
            <button v-if="!templates.length" type="button" @click="loadTemplates">다시 불러오기</button>
          </div>
          <div class="row">
            <label>가로 (mm)<input v-model.number="cardSettings.width" type="number" min="0.01" max="190" step="0.01"></label>
            <label>세로 (mm)<input v-model.number="cardSettings.height" type="number" min="0.01" max="277" step="0.01"></label>
          </div>
          <p v-if="!canPreview" class="notice">A4 인쇄 영역은 최대 190 × 277mm입니다.</p>
          <label>인쇄 면
            <select v-model="cardSettings.duplex"><option :value="false">단면 · 선택한 언어</option><option :value="true">양면 · 첫 언어 앞면, 나머지 뒷면</option></select>
          </label>
          <fieldset class="language-settings">
            <legend>카드에 표시할 언어</legend>
            <label v-for="language in languageOptions" :key="language.tag">
              <input v-model="displaySettings.languageTags" type="checkbox" :value="language.tag">
              {{ language.label }}
            </label>
          </fieldset>
        </div>
        <div v-if="canPreview" ref="previewArea" class="faces design-sample">
          <div v-for="(face, index) in draftFaces" :key="index" :style="draftStyle">
            <CardFace :card="draftCard" :design="design" :descriptions="face" />
          </div>
        </div>
        <p v-if="printDraftIssue && printDraftIssue !== discountIssue" class="notice">{{ printDraftIssue }}</p>
        <p v-if="previewOverflow" class="notice">카드에 내용이 다 들어가지 않습니다. 카드 규격을 늘려 주세요.</p>
        <div class="preview-actions">
          <button type="button" :disabled="saveBusy || busy || !editReady" @click="saveCard">{{ cardId ? '수정 저장' : '카드 저장' }}</button>
          <button class="button" :disabled="Boolean(printDraftIssue) || previewOverflow" @click="confirmReviewAndAddToPrint">인쇄 목록에 추가</button>
        </div>
        <p class="notice" role="status">{{ saveStatus }}</p>
        <p class="notice" role="status">{{ draftStatus }}</p>
      </aside>
    </div>
  </main>
</template>
