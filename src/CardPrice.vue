<script setup lang="ts">
import type { CardDetails } from './CardFace.vue'

defineProps<{ card: CardDetails }>()
</script>

<template>
  <div v-if="card.specs" class="card-specs">
    <template v-if="card.discount">{{ card.discount.prefix }}<s class="discount-original">{{ card.discount.regular }}</s> <span class="discount-arrow">→</span> <strong class="discount-price">{{ card.discount.sale }}</strong></template>
    <template v-else-if="card.price">{{ card.specs.slice(0, -card.price.length) }}<strong class="card-price">{{ card.price }}</strong></template>
    <template v-else>{{ card.specs }}</template>
  </div>
</template>
