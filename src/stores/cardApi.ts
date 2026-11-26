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
    async translate(descriptionKo: string, signal: AbortSignal) {
      this.translating = true
      try {
        const data = await request<{ translations: Translation[] }>('/card/translation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ descriptionKo }),
          signal,
        })
        return data.translations
      } finally {
        this.translating = false
      }
    },
  },
})
