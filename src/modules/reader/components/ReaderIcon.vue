<template>
  <svg class="reader-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.72" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path v-for="(path, index) in archiveIcons[name] || archiveIcons.book" :key="index" :d="path.d" :fill="path.fill ? 'currentColor' : 'none'" :stroke="path.fill ? 'none' : 'currentColor'" :opacity="path.opacity ?? 1" :stroke-width="1.72 * (path.width ?? 1)" :transform="path.transform" /></svg>
</template>
<script setup lang="ts">
import { archiveIcons } from './archiveIcons'
defineProps<{ name: string }>()
</script>
