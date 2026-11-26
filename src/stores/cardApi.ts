import { defineStore } from 'pinia'

type Template = { templateId: number; templateName: string; templateKey: string | null }
type Translation = { languageCode: number; description: string }

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch('/api/medilingo/v1' + path, options)
  const result = await response.json().catch(() => null)
  if (!response.ok || result?.code !== 0) {
    throw new Error(result?.data?.message || '서버 요청에 실패했습니다.')
  }
  return result.data
}

async function translateText(descriptionKo: string, signal: AbortSignal) {
  const data = await request<{ translations: Translation[] }>('/card/translation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ descriptionKo }),
    signal,
  })
  return new Map(data.translations.map(({ languageCode, description }) => [languageCode, description]))
}

export const useCardApiStore = defineStore('cardApi', {
  state: () => ({
    templates: [] as Template[],
    templateStatus: '',
    translating: false,
  }),
  actions: {
    async loadTemplates() {
      if (this.templateStatus === '디자인을 불러오는 중입니다.') return
      this.templateStatus = '디자인을 불러오는 중입니다.'
      try {
        const data = await request<{ templates: Template[] }>('/template/list')
        this.templates = data.templates
        this.templateStatus = this.templates.length ? '' : '등록된 활성 디자인이 없습니다.'
      } catch {
        this.templateStatus = '디자인을 불러오지 못했습니다.'
      }
    },
    async translate(name: string, descriptionKo: string, signal: AbortSignal) {
      this.translating = true
      try {
        const descriptions = await translateText(descriptionKo, signal)
        const titleLines: (Map<number, string> | null)[] = []
        for (const line of name.split(/\r?\n/)) {
          // Translate each nonempty title line independently so the provider
          // cannot merge lines or remove blank lines in the original title.
          titleLines.push(line.trim() ? await translateText(line, signal) : null)
        }
        return [...descriptions].map(([languageCode, description]) => ({
          languageCode,
          description,
          name: titleLines.map(line =>
            line?.get(languageCode)?.trim().replace(/\s*\r?\n\s*/g, ' ') ?? '').join('\n'),
        }))
      } finally {
        this.translating = false
      }
    },
  },
})
