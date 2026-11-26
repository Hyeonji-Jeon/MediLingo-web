<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import PrintSheet, { type PrintPlacement } from './PrintSheet.vue'
import { A4 } from './print.mjs'

defineProps<{ sheet: PrintPlacement[]; back: boolean }>()

const frame = ref<HTMLElement>()
const scale = ref(0)
let observer: ResizeObserver | undefined

onMounted(() => {
  if (!frame.value) return
  const paperWidthPx = A4.width * 96 / 25.4
  observer = new ResizeObserver(([entry]) => {
    scale.value = entry.contentRect.width / paperWidthPx
  })
  observer.observe(frame.value)
})

onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div ref="frame" class="fitted-sheet">
    <PrintSheet :sheet="sheet" :back="back" :style="{ transform: 'scale(' + scale + ')' }" />
  </div>
</template>
