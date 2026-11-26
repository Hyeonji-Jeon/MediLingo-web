<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useCardApiStore } from './stores/cardApi'
import CardFace from './CardFace.vue'
import AutoGrowTextarea from './AutoGrowTextarea.vue'
import { A4, packSheets, validQuantity, validSize, validTranslation } from './print.mjs'

type Description = { language: string; name?: string; text: string }
type CardDetails = { name: string; capacityAndPrice: string; design: string }
type PrintItem = {
  id: number; card: CardDetails; front: Description[]; back: Description[];
  width: number; height: number; quantity: number
}

const languages = [
  { label: '영어', tag: 'en' },
  { label: '중국어', tag: 'zh-Hans' },
  { label: '일본어', tag: 'ja' },
]
const cardApi = useCardApiStore()
const { templates, templateStatus, translating: busy } = storeToRefs(cardApi)
const templateId = ref<number>()
const name = ref('')
const capacity = ref('')
const price = ref<number | ''>('')
const description = ref('')
const width = ref(90)
const height = ref(65)
const duplex = ref(false)
const translations = ref(['', '', ''])
const translatedNames = ref(['', '', ''])
const items = ref<PrintItem[]>([])
const printDuplex = ref(false)
const translationStatus = ref('')
const printStatus = ref('')
const printing = ref(false)
const pageIndex = ref(0)
const cardDialog = ref<HTMLDialogElement>()
const previewArea = ref<HTMLElement>()
const previewOverflow = ref(false)
const printArea = ref<HTMLElement>()
let nextId = 0
let draftVersion = 0
let translationRequest: AbortController | undefined

const source = computed(() => description.value.trim())
const validPrice = computed(() => price.value === '' || (
  Number.isInteger(price.value) && price.value >= 0 && price.value <= 2147483647
))
const formattedPrice = computed(() =>
  price.value !== '' && validPrice.value ? '₩' + price.value.toLocaleString('ko-KR') : '')
const sourceLength = computed(() => [...source.value].length)
const selectedTemplate = computed(() => templates.value.find(item => item.templateId === templateId.value))
const design = computed(() => selectedTemplate.value?.templateKey ?? 'print-monochrome')
const canPreview = computed(() => validSize(width.value, height.value))
const draftCard = computed(() => ({
  name: name.value,
  capacityAndPrice: [capacity.value.trim(), formattedPrice.value].filter(Boolean).join(' / '),
  design: design.value,
}))
const draftFaces = computed(() => {
  const original = source.value ? [{ language: 'ko', text: source.value }] : []
  const translated = languages.map(({ tag }, code) => ({
    language: tag, name: translatedNames.value[code], text: translations.value[code],
  })).filter(({ name, text }) => name.trim() || text.trim())
  return duplex.value ? [original, translated] : [[...original, ...translated]]
})
const printDraftIssue = computed(() => {
  if (!selectedTemplate.value) return '인쇄하려면 디자인을 선택하세요.'
  if (!name.value.trim() || !source.value) return '인쇄하려면 약품명과 한국어 설명을 입력하세요.'
  if (sourceLength.value > 500) return '한국어 설명을 500자 이내로 입력하세요.'
  if (!validPrice.value || !canPreview.value) return '가격과 카드 규격을 확인하세요.'
  if (busy.value) return '번역이 끝나면 인쇄 목록에 추가할 수 있습니다.'
  const invalidLanguages = languages.filter((_, code) => !validTranslation(translations.value[code]))
  if (invalidLanguages.length) {
    return invalidLanguages.map(({ label }) => label).join('·') + ' 번역을 1~500자로 입력하세요.'
  }
  return ''
})
const validQueue = computed(() => items.value.length > 0 && items.value.every(item => validQuantity(item.quantity)))
const sheets = computed(() => validQueue.value ? packSheets(items.value) : [])
const pages = computed(() => sheets.value.flatMap(sheet => printDuplex.value
  ? [{ sheet, back: false }, { sheet, back: true }] : [{ sheet, back: false }]))
const activePage = computed(() => Math.min(pageIndex.value, Math.max(0, pages.value.length - 1)))
const draftStyle = computed(() => ({ width: width.value + 'mm', height: height.value + 'mm' }))

async function loadTemplates() {
  await cardApi.loadTemplates()
  templateId.value ??= templates.value[0]?.templateId
}
onMounted(loadTemplates)

function sourceChanged() {
  draftVersion++
  translationRequest?.abort()
  translations.value = ['', '', '']
  translatedNames.value = ['', '', '']
  translationStatus.value = ''
}

async function translate() {
  if (busy.value || !description.value.trim() || !source.value || sourceLength.value > 500) return
  const version = draftVersion
  const request = new AbortController()
  translationRequest = request
  translationStatus.value = '번역 중입니다.'
  try {
    const results = await cardApi.translate(description.value, source.value, request.signal)
    if (version !== draftVersion) return
    translations.value = languages.map((_, code) =>
      results.find(item => item.languageCode === code)?.description ?? '')
    translatedNames.value = languages.map((_, code) =>
      results.find(item => item.languageCode === code)?.name ?? '')
    translationStatus.value = '원문과 대조해 각 번역을 검토해 주세요.'
  } catch (error) {
    if (version === draftVersion) {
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

async function openPreview() {
  printStatus.value = ''
  previewOverflow.value = false
  cardDialog.value?.showModal()
  await nextTick()
  await document.fonts.ready
  if (cardDialog.value?.open) previewOverflow.value = hasOverflow(previewArea.value)
}

watch(draftFaces, () => {
  if (cardDialog.value?.open) previewOverflow.value = hasOverflow(previewArea.value)
}, { flush: 'post' })

function confirmReviewAndAddToPrint() {
  printStatus.value = ''
  if (printDraftIssue.value) return
  if (hasOverflow(previewArea.value)) {
    previewOverflow.value = true
    return
  }
  if (items.value.length && duplex.value !== printDuplex.value) {
    printStatus.value = '단면과 양면 카드는 각각 인쇄해 주세요.'
    return
  }
  printDuplex.value = duplex.value
  items.value.push({
    id: ++nextId, card: draftCard.value, width: width.value, height: height.value, quantity: 1,
    front: draftFaces.value[0], back: draftFaces.value[1] ?? [],
  })
  cardDialog.value?.close()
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
          <h2>카드 설정</h2>
          <label>디자인
            <select v-model="templateId" :disabled="!templates.length">
              <option v-for="template in templates" :key="template.templateId" :value="template.templateId">
                {{ template.templateName }}
              </option>
            </select>
          </label>
          <div v-if="templateStatus" class="notice">{{ templateStatus }}
            <button v-if="!templates.length" type="button" @click="loadTemplates">다시 불러오기</button>
          </div>
          <div class="row">
            <label>가로 (mm)<input v-model.number="width" type="number" min="0.01" max="190" step="0.01"></label>
            <label>세로 (mm)<input v-model.number="height" type="number" min="0.01" max="277" step="0.01"></label>
          </div>
          <p v-if="!validSize(width, height)" class="notice">A4 인쇄 영역은 최대 190 × 277mm입니다.</p>
          <label>인쇄 면
            <select v-model="duplex"><option :value="false">단면 · 전체 언어</option><option :value="true">양면 · 한국어 앞면, 번역 뒷면</option></select>
          </label>
          <div v-if="canPreview" class="faces design-sample">
            <div v-for="(face, index) in draftFaces" :key="index" :style="draftStyle">
              <CardFace v-bind="draftCard" :descriptions="face" />
            </div>
          </div>
        </section>

        <section class="panel">
          <h2>한국어 원문</h2>
          <p>약품 정보만 입력해 주세요. 환자의 이름이나 연락처는 입력하지 마세요.</p>
          <label>약품명 <AutoGrowTextarea v-model="name" maxlength="100" @update:model-value="sourceChanged" /></label>
          <div class="row">
            <label>용량·규격 <input v-model="capacity" maxlength="100"></label>
            <label>가격 (원) <input v-model.number="price" type="number" min="0" max="2147483647" step="1"></label>
          </div>
          <p v-if="!validPrice" class="notice">가격은 0~2,147,483,647 사이의 정수로 입력하세요.</p>
          <label>설명 <textarea v-model="description" rows="6" @input="sourceChanged"></textarea></label>
          <div class="footer-row">
            <span :class="{ notice: sourceLength > 500 }">설명 {{ sourceLength }} / 500자</span>
            <button class="button" :disabled="busy || !description.trim() || !source || sourceLength > 500" @click="translate">자동 번역</button>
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
        <button class="button" :disabled="!canPreview" @click="openPreview">카드 미리보기</button>
      </section>

      <section class="panel" id="printing">
        <h2>인쇄 목록</h2>
        <p v-if="!items.length">미리보기에서 검토 완료된 카드를 추가하세요.</p>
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
          <div v-if="pages.length" class="sheet-preview">
            <div class="pager">
              <button :disabled="activePage === 0" @click="pageIndex = activePage - 1">이전</button>
              <span>{{ activePage + 1 }} / {{ pages.length }} 페이지 · {{ pages[activePage].back ? '뒷면' : '앞면' }}</span>
              <button :disabled="activePage >= pages.length - 1" @click="pageIndex = activePage + 1">다음</button>
            </div>
            <div class="sheet-scroll">
              <div class="sheet">
                <div v-for="(entry, index) in pages[activePage].sheet" :key="index" class="positioned"
                  :style="{left: (pages[activePage].back ? entry.backX : entry.x) + 'mm', top: entry.y + 'mm', width: entry.item.width + 'mm', height: entry.item.height + 'mm'}">
                  <CardFace v-bind="entry.item.card"
                    :descriptions="pages[activePage].back ? entry.item.back : entry.item.front" />
                </div>
              </div>
            </div>
          </div>
        </template>
      </section>
    </main>

    <dialog ref="cardDialog">
      <header class="footer-row"><h2>카드 미리보기</h2><button @click="cardDialog?.close()">닫기</button></header>
      <div class="faces" ref="previewArea">
        <div v-for="(face, index) in draftFaces" :key="index" :style="draftStyle">
          <CardFace v-bind="draftCard" :descriptions="face" />
        </div>
      </div>
      <p v-if="printDraftIssue" class="notice">{{ printDraftIssue }}</p>
      <p v-else>약사가 세 언어의 번역을 원문과 대조하고 복용량, 횟수, 단위를 확인한 뒤 추가하세요.</p>
      <p v-if="previewOverflow" class="notice" role="status">카드에 내용이 다 들어가지 않습니다. 카드 규격을 늘려 주세요.</p>
      <p class="notice" role="status">{{ printStatus }}</p>
      <button class="button" :disabled="Boolean(printDraftIssue) || previewOverflow" @click="confirmReviewAndAddToPrint">검토 확인 및 인쇄 목록에 추가</button>
    </dialog>
  </div>

  <div v-if="printing && validQueue" ref="printArea" class="print-area" aria-hidden="true">
    <div v-for="(page, index) in pages" :key="index" class="sheet" :style="{width: A4.width + 'mm', height: A4.height + 'mm'}">
      <div v-for="(entry, slot) in page.sheet" :key="slot" class="positioned"
        :style="{left: (page.back ? entry.backX : entry.x) + 'mm', top: entry.y + 'mm', width: entry.item.width + 'mm', height: entry.item.height + 'mm'}">
        <CardFace v-bind="entry.item.card" :descriptions="page.back ? entry.item.back : entry.item.front" />
      </div>
    </div>
  </div>
</template>
