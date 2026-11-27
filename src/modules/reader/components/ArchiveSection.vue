<template><header class="archive-section"><div class="archive-rule"><span class="archive-code">{{ code }}</span><i /><b /></div><h2>{{ title }}</h2><p v-if="subtitle">{{ subtitle }}</p></header></template>
<script setup lang="ts">
withDefaults(defineProps<{ title: string; code?: string; subtitle?: string }>(), { code: 'COLLECTION / REGION', subtitle: '' })
</script>
