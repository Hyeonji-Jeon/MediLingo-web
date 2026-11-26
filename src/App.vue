<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useCardApiStore } from './stores/cardApi'
import CardFace from './CardFace.vue'
import AutoGrowTextarea from './AutoGrowTextarea.vue'
import PrintSheet, { type PrintItem } from './PrintSheet.vue'
import { formatCardSpecs } from './cardDisplay.mjs'
import { packSheets, validQuantity, validSize } from './print.mjs'

const languages = [
  { label: '영어', tag: 'en' },
  { label: '중국어 간체', tag: 'zh-Hans' },
  { label: '일본어', tag: 'ja' },
]
const languageOptions = [{ label: '한국어', tag: 'ko' }, ...languages]
const cardApi = useCardApiStore()
const { templates, templateStatus, translating: busy } = storeToRefs(cardApi)
const cardSettings = reactive({ templateId: undefined as number | undefined, width: 90, height: 65, duplex: false })
const cardInfo = reactive({ name: '', quantity: '', capacity: '', price: '' as number | '', emphasis: '', description: '' })
const displaySettings = reactive({
  languageTags: languageOptions.map(({ tag }) => tag),
  priceSeparator: 'slash' as 'slash' | 'space',
})
const translations = ref(['', '', ''])
const items = ref<PrintItem[]>([])
const printDuplex = ref(false)
const translationStatus = ref('')
const draftStatus = ref('')
const printStatus = ref('')
const printing = ref(false)
const pageIndex = ref(0)
const previewArea = ref<HTMLElement>()
const previewOverflow = ref(false)
const printArea = ref<HTMLElement>()
let nextId = 0
let translationRequest: AbortController | undefined

const source = computed(() => cardInfo.description.trim())
const validPrice = computed(() => cardInfo.price === '' || (
  Number.isInteger(cardInfo.price) && cardInfo.price >= 0 && cardInfo.price <= 2147483647
))
const formattedPrice = computed(() =>
  cardInfo.price !== '' && validPrice.value ? '₩' + cardInfo.price.toLocaleString('ko-KR') : '')
const sourceLength = computed(() => [...source.value].length)
const selectedTemplate = computed(() => templates.value.find(item => item.templateId === cardSettings.templateId))
const design = computed(() => selectedTemplate.value?.templateKey ?? 'print-monochrome')
const canPreview = computed(() => validSize(cardSettings.width, cardSettings.height))
const draftCard = computed(() => ({
  name: cardInfo.name,
  emphasis: cardInfo.emphasis.trim(),
  specs: formatCardSpecs(cardInfo.quantity, cardInfo.capacity, formattedPrice.value, displaySettings.priceSeparator),
}))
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
  if (!selectedTemplate.value) return '인쇄하려면 디자인을 선택하세요.'
  if (!cardInfo.name.trim()) return '인쇄하려면 약품명을 입력하세요.'
  if (sourceLength.value > 500) return '한국어 설명을 500자 이내로 입력하세요.'
  if (!validPrice.value || !canPreview.value) return '가격과 카드 규격을 확인하세요.'
  return ''
})
const validQueue = computed(() => items.value.length > 0 && items.value.every(item => validQuantity(item.quantity)))
const sheets = computed(() => validQueue.value ? packSheets(items.value) : [])
const pages = computed(() => sheets.value.flatMap(sheet => printDuplex.value
  ? [{ sheet, back: false }, { sheet, back: true }] : [{ sheet, back: false }]))
const activePage = computed(() => Math.min(pageIndex.value, Math.max(0, pages.value.length - 1)))
const currentPage = computed(() => pages.value[activePage.value])
const draftStyle = computed(() => ({ width: cardSettings.width + 'mm', height: cardSettings.height + 'mm' }))

async function loadTemplates() {
  await cardApi.loadTemplates()
  cardSettings.templateId ??= templates.value[0]?.templateId
}
onMounted(() => {
  void loadTemplates()
  void document.fonts.ready.then(checkPreviewOverflow)
})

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

function hasOverflow(area: HTMLElement | undefined) {
  return Array.from(area?.querySelectorAll<HTMLElement>('.card-face') ?? []).some(
    face => face.scrollHeight > face.clientHeight || face.scrollWidth > face.clientWidth,
  )
}

function checkPreviewOverflow() {
  previewOverflow.value = hasOverflow(previewArea.value)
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
  if (items.value.length && cardSettings.duplex !== printDuplex.value) {
    draftStatus.value = '단면과 양면 카드는 각각 인쇄해 주세요.'
    return
  }
  printDuplex.value = cardSettings.duplex
  items.value.push({
    id: ++nextId, card: draftCard.value, design: design.value,
    width: cardSettings.width, height: cardSettings.height, quantity: 1,
    front: draftFaces.value[0], back: draftFaces.value[1] ?? [],
  })
  draftStatus.value = '인쇄 목록에 추가했습니다.'
}

async function printCards() {
  if (!validQueue.value || printing.value) return
  printStatus.value = ''
  printing.value = true
  const finishPrint = () => { printing.value = false }
  try {
    await nextTick()
    await document.fonts.ready
    if (!validQueue.value || hasOverflow(printArea.value)) {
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
  <div class="workspace">
    <header class="top"><a href="#">MediLingo</a><nav><a href="#editor">카드 제작</a><a href="#printing">인쇄 목록</a></nav></header>
    <main>
      <section class="intro">
        <h1>다국어 약품 안내 카드</h1>
        <p>약품 정보를 입력하고 번역을 검토한 뒤, 환자에게 전달할 안내 카드를 인쇄하세요.</p>
        <a class="button" href="#editor">카드 제작 시작</a>
      </section>

      <div class="editor-grid" id="editor">
        <section class="panel">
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
          <div v-if="canPreview" ref="previewArea" class="faces design-sample">
            <div v-for="(face, index) in draftFaces" :key="index" :style="draftStyle">
              <CardFace :card="draftCard" :design="design" :descriptions="face" />
            </div>
          </div>
        </section>

        <section class="panel">
          <label>약품명 <AutoGrowTextarea v-model="cardInfo.name" maxlength="100" @update:model-value="sourceChanged" /></label>
          <div class="row">
            <label>수량 (선택) <input v-model="cardInfo.quantity" maxlength="100" placeholder="예: 1ea"></label>
            <label>용량·규격 (선택) <input v-model="cardInfo.capacity" maxlength="100" placeholder="예: 10mL"></label>
            <label>가격 앞 구분자
            <select v-model="displaySettings.priceSeparator">
              <option value="slash">슬래시 ( / )</option>
              <option value="space">공백</option>
            </select>
          </label>
          <label>가격 (원, 선택) <input v-model.number="cardInfo.price" type="number" min="0" max="2147483647" step="1"></label>
          </div>
          <p v-if="!validPrice" class="notice">가격은 0~2,147,483,647 사이의 정수로 입력하세요.</p>
          <label>설명 <textarea v-model="cardInfo.description" rows="6" @input="sourceChanged"></textarea></label>
          <div class="footer-row">
            <span :class="{ notice: sourceLength > 500 }">설명 {{ sourceLength }} / 500자</span>
            <button class="button" :disabled="busy || !source || sourceLength > 500" @click="translate">자동 번역</button>
          </div>
          <p class="notice" role="status">{{ translationStatus }}</p>
        </section>
      </div>

      <section class="panel">
        <h2>번역 검토</h2>
        <div class="languages">
          <div v-for="(language, code) in languages" :key="code">
            <label>{{ language.label }} 설명
              <textarea v-model="translations[code]" rows="6" :lang="language.tag" :disabled="busy"></textarea>
            </label>
          </div>
        </div>
        <p v-if="printDraftIssue" class="notice">{{ printDraftIssue }}</p>
        <p v-else-if="reviewLanguages">미리보기의 {{ reviewLanguages }} 번역을 원문과 대조한 뒤 추가하세요.</p>
        <p v-if="previewOverflow" class="notice">카드에 내용이 다 들어가지 않습니다. 카드 규격을 늘려 주세요.</p>
        <button class="button" :disabled="Boolean(printDraftIssue) || previewOverflow" @click="confirmReviewAndAddToPrint">인쇄 목록에 추가</button>
        <p class="notice" role="status">{{ draftStatus }}</p>
      </section>

      <section class="panel" id="printing">
        <h2>인쇄 목록</h2>
        <p v-if="!items.length">번역 검토에서 카드를 확인한 뒤 인쇄 목록에 추가하세요.</p>
        <template v-else>
          <p>추가한 시점의 카드가 인쇄됩니다. 변경한 카드는 기존 항목을 제거하고 다시 추가하세요.</p>
          <div v-for="item in items" :key="item.id" class="queue-row">
            <span>{{ item.card.name }} · {{ item.width }} × {{ item.height }}mm</span>
            <label>수량 <input v-model.number="item.quantity" type="number" min="1" step="1"></label>
            <button @click="items = items.filter(entry => entry.id !== item.id)">제거</button>
          </div>
          <p v-if="!validQueue" class="notice">수량은 1 이상의 정수로 입력하세요.</p>
          <p v-else>A4 세로 · 실제 크기(100%) · 머리글과 바닥글 끄기<span v-if="printDuplex"> · 양면 긴 쪽 넘김</span></p>
          <p class="notice" role="status">{{ printStatus }}</p>
          <button class="button" :disabled="!validQueue || printing" @click="printCards">A4 인쇄</button>
          <div v-if="currentPage" class="sheet-preview">
            <div class="pager">
              <button :disabled="activePage === 0" @click="pageIndex = activePage - 1">이전</button>
              <span>{{ activePage + 1 }} / {{ pages.length }} 페이지 · {{ currentPage.back ? '뒷면' : '앞면' }}</span>
              <button :disabled="activePage >= pages.length - 1" @click="pageIndex = activePage + 1">다음</button>
            </div>
            <div class="sheet-scroll">
              <PrintSheet :sheet="currentPage.sheet" :back="currentPage.back" />
            </div>
          </div>
        </template>
      </section>
    </main>

  </div>

  <div v-if="printing && validQueue" ref="printArea" class="print-area" aria-hidden="true">
    <PrintSheet v-for="(page, index) in pages" :key="index" :sheet="page.sheet" :back="page.back" />
  </div>
</template>
