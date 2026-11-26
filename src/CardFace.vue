<script setup lang="ts">
defineProps<{
  name: string
  capacityAndPrice: string
  descriptions: { language: string; name?: string; text: string }[]
  design: string
}>()
</script>

<template>
  <article class="card-face" :data-design="design">
    <header class="card-header">
      <strong v-if="name.trim()" class="card-name">{{ name }}</strong>
      <div v-if="capacityAndPrice" class="card-specs">{{ capacityAndPrice }}</div>
    </header>
    <div v-if="descriptions.length" class="card-descriptions">
      <div v-for="description in descriptions" :key="description.language"
        class="card-language" :lang="description.language">
        <div v-if="description.name?.trim()" class="card-translated-name">{{ description.name }}</div>
        <p v-if="description.text.trim()" class="card-description">{{ description.text }}</p>
      </div>
    </div>
  </article>
</template>
