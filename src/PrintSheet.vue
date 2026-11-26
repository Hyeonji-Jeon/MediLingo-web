<script lang="ts">
import type { CardDescription, CardDetails } from './CardFace.vue'

export type PrintItem = {
  id: number; card: CardDetails; design: string; front: CardDescription[]; back: CardDescription[];
  width: number; height: number; quantity: number
}
export type PrintPlacement = { item: PrintItem; x: number; y: number; backX: number }
</script>

<script setup lang="ts">
import CardFace from './CardFace.vue'

defineProps<{
  sheet: PrintPlacement[]
  back: boolean
}>()
</script>

<template>
  <div class="sheet">
    <div v-for="(entry, index) in sheet" :key="index" class="positioned"
      :style="{ left: (back ? entry.backX : entry.x) + 'mm', top: entry.y + 'mm',
        width: entry.item.width + 'mm', height: entry.item.height + 'mm' }">
      <CardFace :card="entry.item.card" :design="entry.item.design"
        :descriptions="back ? entry.item.back : entry.item.front" />
    </div>
  </div>
</template>
