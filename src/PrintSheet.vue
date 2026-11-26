<script lang="ts">
type Description = { language: string; text: string }
type CardDetails = { name: string; capacityAndPrice: string; design: string }

export type PrintItem = {
  id: number; card: CardDetails; front: Description[]; back: Description[];
  width: number; height: number; quantity: number
}
</script>

<script setup lang="ts">
import CardFace from './CardFace.vue'

defineProps<{
  sheet: { item: PrintItem; x: number; y: number; backX: number }[]
  back: boolean
}>()
</script>

<template>
  <div class="sheet">
    <div v-for="(entry, index) in sheet" :key="index" class="positioned"
      :style="{ left: (back ? entry.backX : entry.x) + 'mm', top: entry.y + 'mm',
        width: entry.item.width + 'mm', height: entry.item.height + 'mm' }">
      <CardFace v-bind="entry.item.card" :descriptions="back ? entry.item.back : entry.item.front" />
    </div>
  </div>
</template>
