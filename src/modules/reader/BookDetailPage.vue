<template>
  <main v-if="book" class="reader-main reader-detail-main">
    <header class="reader-app-header"><RouterLink class="reader-icon-button" to="/read" aria-label="返回书架"><ReaderIcon name="back" /></RouterLink><div class="reader-detail-header-title"><span class="archive-code">BOOK / DETAILS</span><span>书籍详情</span></div><button class="reader-icon-button" aria-label="导出书籍" @click="exportOpen = true"><ReaderIcon name="more" /></button></header>
    <section class="reader-detail-hero">
      <ReaderCover :book="book" :width="118" />
      <div class="reader-detail-copy">
        <h1>{{ book.title }}</h1>
        <p class="reader-detail-author">{{ book.author }}</p>
        <p class="reader-detail-source">{{ book.sourceName }}</p><span class="reader-format-tag">{{ book.format.toUpperCase() }}</span>
        <p class="reader-detail-meta">{{ book.chapters.length }} 章 · {{ wordCount }} 字</p>
      </div>
    </section>
    <section v-if="description" class="reader-synopsis"><ArchiveSection title="简介" code="01 / SYNOPSIS" /><p :class="{ expanded: synopsisExpanded }">{{ description }}</p><button v-if="description.length > 100" class="reader-text-button" @click="synopsisExpanded = !synopsisExpanded">{{ synopsisExpanded ? '收起简介' : '展开全部' }}<ReaderIcon name="down" /></button></section>
    <section class="reader-directory">
      <ArchiveSection title="目录" code="02 / CONTENTS" /><div class="reader-search-field reader-directory-search"><ReaderIcon name="search" /><input v-model.trim="filter" aria-label="筛选章节" placeholder="查找章节"></div>
      <div v-for="group in chapterGroups" :key="group.title" class="reader-volume">
        <h3>{{ group.title }}<span>{{ group.chapters.length }} 章</span></h3>
        <div class="reader-chapter-grid">
          <RouterLink v-for="chapter in group.chapters" :key="chapter.item.id" :class="{ current: chapter.index === book.currentChapter }" :to="`/read/book/${book.id}/chapter/${chapter.index}`"><span>{{ String(chapter.index + 1).padStart(3, '0') }}</span>{{ chapter.item.title }}</RouterLink>
        </div>
      </div>
      <div v-if="!chapterGroups.length" class="reader-empty"><b>没有匹配的章节</b><p>换一个关键词试试。</p></div>
    </section>
    <div class="reader-detail-actions"><RouterLink class="reader-glass-button" to="/read"><ReaderIcon name="shelf" />书架</RouterLink><RouterLink class="reader-primary" :to="`/read/book/${book.id}/chapter/${book.currentChapter}`"><ReaderIcon name="book" />{{ book.currentChapter || book.currentOffset ? '继续阅读' : '开始阅读' }}</RouterLink></div>
    <ReaderSheet v-model:open="exportOpen" title="导出书籍"><p class="reader-sheet-description">{{ book.title }}</p><button class="reader-sheet-link" @click="exportTxt(book)"><ReaderIcon name="download" />导出 TXT</button><button class="reader-sheet-link" @click="exportBookEpub"><ReaderIcon name="download" />导出 EPUB</button></ReaderSheet>
  </main>
  <main v-else class="reader-main"><div class="reader-empty"><b>{{ error || '正在打开书籍…' }}</b><RouterLink to="/read">返回书架</RouterLink></div></main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import ReaderIcon from './components/ReaderIcon.vue'
import ReaderCover from './components/ReaderCover.vue'
import ReaderSheet from './components/ReaderSheet.vue'
import ArchiveSection from './components/ArchiveSection.vue'
import type { LibraryBook } from './types'
import { exportEpub, exportTxt } from './services/export'
import { getReaderBook } from './services/defaultBooks'
import { markdownPlainText, parseMarkdownBlocks } from './services/markdown'

const route = useRoute()
const book = ref<LibraryBook>()
const error = ref('')
const filter = ref('')
const exportOpen = ref(false), synopsisExpanded = ref(false)
const description = computed(() => {
  if (!book.value) return ''
  if (book.value.format !== 'md') return book.value.description
  // Older cached Markdown books only saved a 150-character excerpt.
  const opening = parseMarkdownBlocks(book.value.chapters[0]?.content ?? '')
    .find((block) => block.kind === 'paragraph')
  return opening ? markdownPlainText(opening.text).replace(/\s+/g, ' ') : book.value.description
})
onMounted(async () => {
  try {
    book.value = await getReaderBook(String(route.params.id))
    if (!book.value) error.value = '没有找到这本书。'
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '书籍加载失败，请刷新重试。'
  }
})
const wordCount = computed(() => new Intl.NumberFormat('zh-CN', { notation: 'compact', maximumFractionDigits: 1 }).format(book.value?.chapters.reduce((sum, chapter) => sum + chapter.content.length, 0) ?? 0))
const chapterGroups = computed(() => {
  if (!book.value) return []
  const chapters = book.value.chapters.map((item, index) => ({ item, index })).filter((chapter) => !filter.value || chapter.item.title.toLocaleLowerCase().includes(filter.value.toLocaleLowerCase()))
  return Array.from({ length: Math.ceil(chapters.length / 50) }, (_, index) => ({
    title: chapters.length > 50 ? `第 ${index * 50 + 1}–${Math.min((index + 1) * 50, chapters.length)} 章` : '正文',
    chapters: chapters.slice(index * 50, (index + 1) * 50),
  }))
})
async function exportBookEpub() { if (book.value) await exportEpub(book.value) }
</script>

