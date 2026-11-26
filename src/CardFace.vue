<script lang="ts">
export type CardDetails = {
  name: string
  emphasis: string
  specs: string
}
export type CardDescription = { language: string; text: string }
</script>

<script setup lang="ts">
defineProps<{
  card: CardDetails
  descriptions: CardDescription[]
  design: string
}>()
</script>

<template>
  <article class="card-face" :data-design="design">
    <header v-if="card.name.trim() || card.emphasis" class="card-header">
      <strong v-if="card.name.trim()" class="card-name">{{ card.name }}</strong>
      <div v-if="card.emphasis" class="card-emphasis">{{ card.emphasis }}</div>
      <div v-if="card.specs" class="card-specs">{{ card.specs }}</div>
    </header>
    <div v-if="descriptions.length" class="card-descriptions">
      <div v-for="description in descriptions" :key="description.language"
        class="card-language" :lang="description.language">
        <p class="card-description">{{ description.text }}</p>
      </div>
    </div>
  </article>
</template>
