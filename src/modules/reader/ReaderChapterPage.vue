<template>
  <main v-if="book && chapter" class="reading-shell" :class="[`theme-${settings.theme}`, { 'chrome-hidden': !chromeVisible }]">
    <header class="reading-toolbar" :inert="!chromeVisible">
      <RouterLink class="reader-icon-button" :to="`/read/book/${book.id}`" aria-label="返回书籍详情"><ReaderIcon name="back" /></RouterLink>
      <RouterLink class="reading-toolbar-title" :to="`/read/book/${book.id}`">{{ book.title }}</RouterLink>
      <button class="reader-icon-button" aria-label="隐藏阅读工具栏" @click="chromeVisible = false"><ReaderIcon name="expand" /></button>
    </header>
    <article class="reading-paper" :style="paperStyle" @click="toggleChrome">
      <div class="reading-chapter-meta"><span>第 {{ chapterIndex + 1 }} 章</span><span class="archive-code">CH.{{ String(chapterIndex + 1).padStart(3, '0') }} / TEXT</span></div>
      <h1>{{ chapter.title }}</h1>
      <div v-if="loading" class="reading-loading" role="status">正在从 {{ book.sourceName }} 读取正文…</div>
      <div v-else-if="error" class="reading-error"><b>本章暂时无法读取</b><p>{{ error }}</p><button class="reader-glass-button" @click.stop="loadChapter">重新尝试</button></div>
      <ReaderMarkdown v-else-if="book.format === 'md'" :content="chapter.content" :base-url="book.contentBaseUrl" />
      <div v-else class="reading-content"><p v-for="(paragraph, index) in paragraphs" :key="index">{{ paragraph }}</p></div>
      <footer class="reading-navigation"><RouterLink v-if="chapterIndex > 0" :to="`/read/book/${book.id}/chapter/${chapterIndex - 1}`"><ReaderIcon name="back" />上一章</RouterLink><span v-else>已经是第一章</span><RouterLink v-if="chapterIndex < book.chapters.length - 1" :to="`/read/book/${book.id}/chapter/${chapterIndex + 1}`">下一章<ReaderIcon name="next" /></RouterLink><span v-else>全书完</span></footer>
    </article>
    <div class="reading-location" aria-hidden="true"><span>{{ chapter.title }}</span><span>{{ chapterIndex + 1 }} / {{ book.chapters.length }} · {{ Math.round(chapterProgress) }}%</span></div>
    <button v-if="!chromeVisible" class="reading-restore" aria-label="显示阅读工具栏" @click="chromeVisible = true"><ReaderIcon name="more" /></button>
    <div class="reading-bottom-controls" :inert="!chromeVisible">
      <div class="reading-progress-control"><button class="reader-icon-button bare" aria-label="上一章" :disabled="chapterIndex === 0" @click="goChapter(chapterIndex - 1)"><ReaderIcon name="back" /></button><div><span>第 {{ chapterIndex + 1 }} 章 <b>{{ Math.round(chapterProgress) }}%</b></span><input :value="chapterProgress" type="range" min="0" max="100" step="1" aria-label="本章阅读进度" @input="seekChapter"></div><button class="reader-icon-button bare" aria-label="下一章" :disabled="chapterIndex >= book.chapters.length - 1" @click="goChapter(chapterIndex + 1)"><ReaderIcon name="next" /></button></div>
      <nav class="reader-bottom-dock reading-dock" aria-label="阅读工具栏"><button @click="tocOpen = true"><ReaderIcon name="list" /><span>目录</span></button><button @click="settingsOpen = true"><ReaderIcon name="type" /><span>外观</span></button><button @click="toggleNight"><ReaderIcon :name="settings.theme === 'night' ? 'sun' : 'moon'" /><span>{{ settings.theme === 'night' ? '日间' : '夜读' }}</span></button><RouterLink to="/read"><ReaderIcon name="shelf" /><span>书架</span></RouterLink></nav>
    </div>
    <ReaderSheet v-model:open="tocOpen" title="目录"><ArchiveSection :title="book.title" code="BOOK / CONTENTS" /><div class="reader-search-field reader-directory-search"><ReaderIcon name="search" /><input v-model.trim="tocQuery" aria-label="搜索目录" placeholder="查找章节"></div><nav class="reading-toc"><RouterLink v-for="item in filteredChapters" :key="item.chapter.id" :aria-current="item.index === chapterIndex ? 'page' : undefined" :class="{ current: item.index === chapterIndex }" :to="`/read/book/${book.id}/chapter/${item.index}`" @click="tocOpen = false"><span>{{ String(item.index + 1).padStart(3, '0') }}</span>{{ item.chapter.title }}<ReaderIcon v-if="item.index === chapterIndex" name="book" /></RouterLink><p v-if="!filteredChapters.length" class="reader-empty">没有匹配的章节</p></nav></ReaderSheet>
    <ReaderSheet v-model:open="settingsOpen" title="外观"><ArchiveSection title="阅读排版" code="READER / APPEARANCE" />
      <div class="reading-settings">
        <label><span>字号</span><input v-model.number="settings.fontSize" type="range" min="10" max="30"><output>{{ settings.fontSize }} px</output></label>
        <label><span>行距</span><input v-model.number="settings.lineHeight" type="range" min="1.2" max="2.5" step="0.01"><output>{{ settings.lineHeight.toFixed(2) }}</output></label>
        <label><span>页边距</span><input v-model.number="settings.margin" type="range" min="12" max="48"><output>{{ settings.margin }} px</output></label>
        <label><span>段间距</span><input v-model.number="settings.paragraphGap" type="range" min="0" max="32"><output>{{ settings.paragraphGap }} px</output></label>
        <label class="reading-width-setting"><span>版心</span><input v-model.number="settings.contentWidth" type="range" min="560" max="960" step="20"><output>{{ settings.contentWidth }} px</output></label>
      </div>
      <fieldset class="reader-choice-group reading-themes"><legend>纸张</legend><div><button v-for="theme in themes" :key="theme.value" :class="{ active: settings.theme === theme.value }" :aria-pressed="settings.theme === theme.value" @click="settings.theme = theme.value"><i :style="{ background: theme.color }" />{{ theme.label }}</button></div></fieldset>
      <button class="reader-glass-button reader-full-button" @click="settings = { ...defaultReaderSettings }">恢复默认排版</button>
    </ReaderSheet>
  </main>
  <main v-else class="reading-shell theme-paper"><div class="reader-empty"><b>{{ error || '正在翻开书页…' }}</b><RouterLink class="reader-glass-button" to="/read">返回书架</RouterLink></div></main>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import type { LibraryBook, ReaderSettings } from './types'
import ReaderMarkdown from './components/ReaderMarkdown.vue'
import ReaderIcon from './components/ReaderIcon.vue'
import ReaderSheet from './components/ReaderSheet.vue'
import ArchiveSection from './components/ArchiveSection.vue'
import { getReaderBook } from './services/defaultBooks'
import { fetchChapterContent } from './services/sourceEngine'
import { defaultReaderSettings, loadReaderSettings, loadSources, saveBook, saveReaderSettings } from './services/storage'

const route = useRoute(), router = useRouter()
const book = ref<LibraryBook>(), chapterIndex = ref(0), loading = ref(false), error = ref('')
const tocOpen = ref(false), settingsOpen = ref(false), settings = ref(loadReaderSettings())
const chromeVisible = ref(true), chapterProgress = ref(0), tocQuery = ref('')
let saveTimer = 0, generation = 0, restoring = true, previousTheme: ReaderSettings['theme'] = 'paper'
const chapter = computed(() => book.value?.chapters[chapterIndex.value])
const paragraphs = computed(() => chapter.value?.content.split(/\n+/).map((item) => item.trim()).filter(Boolean) ?? [])
const filteredChapters = computed(() => (book.value?.chapters ?? []).map((chapter, index) => ({ chapter, index })).filter(item => !tocQuery.value || item.chapter.title.toLocaleLowerCase().includes(tocQuery.value.toLocaleLowerCase())))
const paperStyle = computed(() => ({ maxWidth: `${settings.value.contentWidth}px`, fontSize: `${settings.value.fontSize}px`, lineHeight: settings.value.lineHeight, '--reading-margin': `${settings.value.margin}px`, '--paragraph-gap': `${settings.value.paragraphGap}px` }))
const themes: { value: ReaderSettings['theme']; label: string; color: string }[] = [
  { value: 'paper', label: '默认', color: '#f7f7f2' }, { value: 'milk', label: '奶白', color: '#f6f5ef' }, { value: 'parchment', label: '羊皮纸', color: '#ede2ca' }, { value: 'green', label: '浅苔', color: '#e4ebdd' }, { value: 'night', label: '夜读', color: '#191919' },
]

async function openRoute() {
  const ticket = ++generation
  window.clearTimeout(saveTimer)
  restoring = true
  error.value = ''
  try {
    const loaded = await getReaderBook(String(route.params.id))
    if (ticket !== generation) return
    book.value = loaded
    if (!loaded?.chapters.length) { error.value = '没有找到这本书或书籍没有章节。'; return }
    const nextChapter = Math.min(Math.max(Math.floor(Number(route.params.chapter) || 0), 0), loaded.chapters.length - 1)
    const offset = loaded.currentChapter === nextChapter ? loaded.currentOffset : 0
    chapterIndex.value = nextChapter
    loaded.currentChapter = nextChapter
    loaded.currentOffset = offset
    loaded.updatedAt = Date.now()
    await loadChapter()
    if (ticket !== generation) return
    await saveBook(loaded)
    await nextTick()
    requestAnimationFrame(() => { if (ticket !== generation) return; window.scrollTo({ top: offset, behavior: 'instant' }); restoring = false; updateProgress() })
  } catch (cause) { if (ticket === generation) { book.value = undefined; error.value = cause instanceof Error ? cause.message : '书籍加载失败，请刷新重试。' } }
}

async function loadChapter() {
  const item = chapter.value, owner = book.value, ticket = generation
  loading.value = false
  if (!owner || !item || item.content || !item.sourceUrl) return
  const source = loadSources().find(entry => entry.id === owner.sourceId)
  if (!source) { error.value = '原书源已被移除，无法继续加载在线章节。'; return }
  loading.value = true
  error.value = ''
  try {
    item.content = await fetchChapterContent(source, item.sourceUrl)
    owner.updatedAt = Date.now()
    await saveBook(owner)
  } catch (cause) { if (ticket === generation) error.value = cause instanceof Error ? cause.message : '正文读取失败。' }
  finally { if (ticket === generation) loading.value = false }
}

function updateProgress() { const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight); chapterProgress.value = max ? Math.min(100, Math.max(0, window.scrollY / max * 100)) : 100 }
function flushProgress() {
  window.clearTimeout(saveTimer)
  if (!book.value || restoring) return
  book.value.currentChapter = chapterIndex.value
  book.value.currentOffset = window.scrollY
  book.value.updatedAt = Date.now()
  return saveBook(book.value)
}
function saveProgress() { updateProgress(); if (restoring || tocOpen.value || settingsOpen.value) return; window.clearTimeout(saveTimer); saveTimer = window.setTimeout(() => { void flushProgress() }, 250) }
function seekChapter(event: Event) { const percent = Number((event.target as HTMLInputElement).value); window.scrollTo({ top: Math.max(0, document.documentElement.scrollHeight - window.innerHeight) * percent / 100, behavior: 'instant' }); saveProgress() }
function goChapter(index: number) { if (book.value && index >= 0 && index < book.value.chapters.length) void router.push(`/read/book/${book.value.id}/chapter/${index}`) }
function toggleNight() { if (settings.value.theme === 'night') settings.value.theme = previousTheme; else { previousTheme = settings.value.theme; settings.value.theme = 'night' } }
function toggleChrome(event: MouseEvent) { if (!(event.target as HTMLElement).closest('a,button,input,select,textarea') && !window.getSelection()?.toString()) chromeVisible.value = !chromeVisible.value }
function keyboard(event: KeyboardEvent) {
  if ((event.target as HTMLElement)?.matches('input,textarea,select') || tocOpen.value || settingsOpen.value) return
  if (event.key === 'ArrowLeft') goChapter(chapterIndex.value - 1)
  if (event.key === 'ArrowRight') goChapter(chapterIndex.value + 1)
  if (event.key === 'Escape') chromeVisible.value = !chromeVisible.value
}
onBeforeRouteLeave(async () => { await flushProgress(); restoring = true })
onBeforeRouteUpdate(async () => { await flushProgress(); restoring = true })
watch(() => route.fullPath, openRoute)
watch(settings, value => { saveReaderSettings(value); void nextTick(updateProgress) }, { deep: true })
onMounted(() => { void openRoute(); window.addEventListener('scroll', saveProgress, { passive: true }); window.addEventListener('keydown', keyboard); window.addEventListener('pagehide', flushProgress); window.addEventListener('resize', updateProgress) })
onBeforeUnmount(() => { void flushProgress(); ++generation; window.removeEventListener('scroll', saveProgress); window.removeEventListener('keydown', keyboard); window.removeEventListener('pagehide', flushProgress); window.removeEventListener('resize', updateProgress) })
</script>

