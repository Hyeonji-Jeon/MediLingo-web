<script setup lang="ts">
defineOptions({ inheritAttrs: false })
const value = defineModel<string>({ required: true })
</script>

<template>
  <span class="growing-textarea">
    <span class="growing-textarea-mirror" aria-hidden="true">{{ value + ' ' }}</span>
    <textarea v-bind="$attrs" v-model="value" rows="1"></textarea>
  </span>
</template>
