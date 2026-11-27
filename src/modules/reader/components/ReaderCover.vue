<template>
  <div class="archive-cover" :style="{ '--cover-width': `${width}px` }">
    <img v-if="book.cover && !failed" :src="book.cover" alt="" loading="lazy" @error="failed = true">
    <div v-else class="archive-cover-fallback"><strong>{{ book.title }}</strong><span>{{ book.author }}</span></div>
  </div>
</template>
<script setup lang="ts">
import { ref, watch } from 'vue'
import type { LibraryBook } from '../types'
const props = withDefaults(defineProps<{ book: Pick<LibraryBook, 'title' | 'author' | 'cover'>; width?: number }>(), { width: 118 })
const failed = ref(false)
watch(() => props.book.cover, () => { failed.value = false })
</script>
