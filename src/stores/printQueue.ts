import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { PrintItem } from '../PrintSheet.vue'
import { packSheets, validQuantity } from '../print.mjs'

export const usePrintQueueStore = defineStore('printQueue', () => {
  const items = ref<PrintItem[]>([])
  const duplex = ref(false)
  const drawerOpen = ref(false)
  const count = computed(() => items.value.length)
  const valid = computed(() => count.value > 0 && items.value.every(item => validQuantity(item.quantity)))
  const pages = computed(() => {
    if (!valid.value) return []
    return packSheets(items.value).flatMap(sheet => duplex.value
      ? [{ sheet, back: false }, { sheet, back: true }]
      : [{ sheet, back: false }])
  })
  let nextId = 0

  function add(card: Omit<PrintItem, 'id' | 'quantity'>, useDuplex: boolean) {
    if (count.value && useDuplex !== duplex.value) return false
    duplex.value = useDuplex
    items.value.push({ ...card, id: ++nextId, quantity: 1 })
    drawerOpen.value = true
    return true
  }

  function remove(id: number) {
    items.value = items.value.filter(item => item.id !== id)
  }

  return { items, duplex, drawerOpen, count, valid, pages, add, remove }
})
