import { defineStore } from 'pinia'
import { useAuthStore } from './auth'

type Template = { templateId: number; templateName: string; templateKey: string | null }
type Translation = { languageCode: number; description: string }
type CardTranslation = Translation & { displayYn: 0 | 1 }
export type SavedCardSummary = {
  cardId: number
  mediName: string
  price: number
  regAt: number
  category: string | null
}
export type CardPayload = {
  templateId: number
  mediName: string
  category: string | null
  quantity: string | null
  capacity: string | null
  price: number
  discountPrice: number | null
  descriptionKo: string
  koDisplayYn: 0 | 1
  width: number
  height: number
  translations: CardTranslation[]
}
export type SavedCard = CardPayload & { cardId: number; regAt: number; modAt: number | null }

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch('/api/medilingo/v1' + path, options)
  if (response.status === 401 && !import.meta.env.DEV) {
    useAuthStore().redirectToLogin()
  }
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
    async listCards(keyword: string, signal: AbortSignal) {
      const params = new URLSearchParams({ keyword })
      return (await request<{ cards: SavedCardSummary[] }>('/card/list?' + params, { signal })).cards
    },
    getCard(id: number, signal: AbortSignal) {
      return request<SavedCard>('/card/detail/' + id, { signal })
    },
    saveCard(card: CardPayload, id?: number) {
      return request<SavedCard>(id ? '/card/detail/' + id : '/card/detail', {
        method: id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(card),
      })
    },
    deleteCard(id: number) {
      return request<Record<string, never>>('/card/detail/' + id, { method: 'DELETE' })
    },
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
