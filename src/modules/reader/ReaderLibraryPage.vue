<template>
  <main class="reader-main reader-library">
    <header class="reader-app-header">
      <div class="reader-masthead"><h1>{{ pageTitle }}</h1><span class="archive-code">{{ pageCode }}</span></div>
      <div class="reader-header-actions">
        <button v-if="view === 'shelf'" class="reader-icon-button" aria-label="搜索书架" :aria-expanded="shelfSearchOpen" @click="shelfSearchOpen = !shelfSearchOpen"><ReaderIcon name="search" /></button>
        <button class="reader-icon-button" aria-label="导入书籍" :disabled="loadingShelf" @click="importOpen = true"><ReaderIcon name="plus" /></button>
        <RouterLink class="reader-icon-button" to="/" aria-label="返回网站首页"><ReaderIcon name="home" /></RouterLink>
      </div>
    </header>
    <input ref="fileInput" class="sr-only" type="file" accept=".md,.markdown,.txt,.text,.epub,text/markdown,text/plain,application/epub+zip" multiple @change="importFiles">
    <div v-if="notice" class="reader-notice" :class="{ error: noticeError }" role="status"><span>{{ notice }}</span><button class="reader-icon-button bare" aria-label="关闭提示" @click="notice = ''"><ReaderIcon name="close" /></button></div>

    <section v-if="view === 'shelf'" class="reader-panel reader-shelf">
      <div v-if="shelfSearchOpen" class="reader-search-field reader-shelf-search"><ReaderIcon name="search" /><input v-model="shelfKeyword" aria-label="搜索书架中的书名或作者" placeholder="搜索书名、作者"><button v-if="shelfKeyword" class="reader-icon-button bare" aria-label="清空搜索" @click="shelfKeyword = ''"><ReaderIcon name="close" /></button></div>
      <template v-if="layout === 'shelf'">
        <ArchiveSection title="立体书架" />
        <div class="reader-collection-toolbar">
          <button class="reader-category reader-glass-button" @click="optionsOpen = true"><ReaderIcon name="folder" /><span>{{ categories[category] }}</span><ReaderIcon name="down" /></button>
          <span>{{ visibleBooks.length }} 本</span><button class="reader-icon-button" aria-label="筛选立体书架" @click="optionsOpen = true"><ReaderIcon name="filter" /></button><button class="reader-icon-button" aria-label="书架视图设置" @click="optionsOpen = true"><ReaderIcon name="grid" /></button>
        </div>
        <ArchiveShelf v-if="visibleBooks.length" :books="visibleBooks.slice(0, 10)" />
      </template>
      <div v-if="loadingShelf" class="reader-loading" role="status">正在整理书架…</div>
      <ArchiveSection :title="layout === 'grid' ? '图书宫格' : '图书列表'" />
      <div class="reader-collection-toolbar">
        <button class="reader-category reader-glass-button" @click="optionsOpen = true"><ReaderIcon name="folder" /><span>{{ categories[category] }}</span><ReaderIcon name="down" /></button>
        <span>{{ visibleBooks.length }} 本</span><button class="reader-icon-button" aria-label="筛选图书列表" @click="optionsOpen = true"><ReaderIcon name="filter" /></button><button class="reader-icon-button" aria-label="切换列表或宫格" @click="layout = layout === 'grid' ? 'shelf' : 'grid'"><ReaderIcon :name="layout === 'grid' ? 'list' : 'grid'" /></button>
      </div>
      <div v-if="visibleBooks.length" class="reader-book-collection" :class="{ 'is-grid': layout === 'grid' }">
        <article v-for="(book, index) in visibleBooks" :key="book.id" class="reader-book-row">
          <RouterLink class="reader-book-open" :to="'/read/book/' + book.id">
            <ReaderCover :book="book" :width="layout === 'grid' ? 160 : 56" />
            <div class="reader-book-copy"><span class="archive-code">BK-{{ String(index + 1).padStart(5, '0') }} / {{ book.format.toUpperCase() }}</span><h3>{{ book.title }}</h3><p>{{ book.author }}</p></div>
          </RouterLink>
          <div class="reader-book-trailing"><button class="reader-icon-button" :aria-label="book.title + '书架操作'" @click="openBookMenu(book)"><ReaderIcon name="more" /></button><span>{{ readingLabel(book) }}</span></div>
        </article>
      </div>
      <div v-else-if="!loadingShelf" class="reader-empty"><ReaderIcon name="book" /><b>{{ books.length ? '暂无符合条件的书籍' : '书架还是空的' }}</b><p>{{ books.length ? '调整分类或搜索条件，再找找看。' : '导入一本 MD、TXT 或 EPUB，开始阅读。' }}</p><button class="reader-glass-button" @click="books.length ? (shelfKeyword = '', category = 'all', readingFilter = 'all') : (importOpen = true)">{{ books.length ? '显示全部书籍' : '导入书籍' }}</button></div>
    </section>

    <section v-else-if="view === 'search'" class="reader-panel reader-search-panel">
      <form class="reader-search-box" @submit.prevent="searchBooks"><div class="reader-search-field"><ReaderIcon name="search" /><input v-model.trim="keyword" aria-label="书名或作者" placeholder="搜索书名、作者" enterkeyhint="search"></div><button class="reader-primary" :disabled="searching || !keyword">{{ searching ? '搜索中…' : '搜索' }}</button></form>
      <ArchiveSection title="在线搜书" code="DISCOVERY / SEARCH" :subtitle="enabledSourceCount ? '从 ' + enabledSourceCount + ' 个启用书源中查找' : '添加书源，发现下一本好书'" />
      <div v-if="sourceReports.length" class="reader-source-report"><span v-for="report in sourceReports" :key="report">{{ report }}</span></div>
      <div v-if="results.length" class="reader-result-list"><article v-for="result in results" :key="result.id" class="reader-result-card"><div><span class="archive-code">{{ result.sourceName }}</span><h3>{{ result.title }}</h3><p>{{ result.author || '未知作者' }} · {{ result.category || result.status || '网络小说' }}</p><small>{{ result.latestChapter || '等待读取目录' }}</small></div><button class="reader-icon-button" :aria-label="'将' + result.title + '加入书架'" :disabled="addingId === result.id" @click="addOnlineBook(result)"><ReaderIcon :name="addingId === result.id ? 'more' : 'plus'" /></button></article></div>
      <div v-else-if="!searching" class="reader-empty"><ReaderIcon name="search" /><b>{{ enabledSourceCount ? '搜索一本想读的书' : '还没有可用书源' }}</b><p>{{ enabledSourceCount ? '输入书名或作者，开始寻找故事。' : '前往书源管理，添加或导入书源。' }}</p><button v-if="!enabledSourceCount" class="reader-glass-button" @click="view = 'sources'">管理书源</button></div>
    </section>

    <section v-else class="reader-panel reader-source-panel">
      <ArchiveSection title="我的书源" code="SOURCES / COLLECTION" :subtitle="enabledSourceCount + ' 个书源已启用'" />
      <div class="reader-source-bundle"><div><h3>so-novel 默认书源</h3><p>内置 {{ bundledSourceCount }} 个书源，导入后即可搜索。</p></div><button class="reader-glass-button" @click="importBundledSources"><ReaderIcon name="plus" />导入书源集</button></div>
      <div class="reader-source-layout"><div class="reader-source-list">
        <article v-for="source in sources" :key="source.id" class="reader-source-item"><button class="reader-switch" :class="{ on: source.enabled }" role="switch" :aria-checked="source.enabled" :aria-label="source.name" @click="toggleSource(source.id)"><i /></button><div><h3>{{ source.name }}</h3><p>{{ source.url }}</p></div><button class="reader-remove" @click="removeSource(source.id)">移除</button></article>
        <div v-if="!sources.length" class="reader-empty"><ReaderIcon name="folder" /><b>尚未添加书源</b><p>导入内置书源，或在下方添加自己的规则。</p></div>
      </div><form class="reader-source-editor" @submit.prevent="importSources">
        <ArchiveSection title="导入书源" code="SOURCES / IMPORT" />
        <label for="source-url">从链接导入</label><div class="reader-source-url"><input id="source-url" v-model.trim="sourceUrl" type="url" placeholder="书源 JSON 地址"><button class="reader-secondary" type="button" :disabled="loadingSourceUrl || !sourceUrl" @click="importSourcesFromUrl">{{ loadingSourceUrl ? '读取中…' : '导入' }}</button></div>
        <div class="reader-editor-label"><label for="source-json">书源 JSON</label><button type="button" @click="sourceJson = sourceTemplate">载入模板</button></div><textarea id="source-json" v-model="sourceJson" spellcheck="false" placeholder="粘贴单条书源或规则数组"></textarea>
        <p class="reader-source-help">部分书源受浏览器跨域限制，可在规则中配置 corsProxy。内置规则来自 <a href="https://github.com/freeok/so-novel" target="_blank" rel="noreferrer">so-novel</a>。</p><button class="reader-primary" :disabled="!sourceJson.trim()">导入规则</button>
      </form></div>
    </section>

    <nav class="reader-bottom-dock" aria-label="阅读模块导航">
      <button :class="{ active: view === 'search' }" :aria-current="view === 'search' ? 'page' : undefined" @click="navigate('search')"><ReaderIcon name="discover" /><span>发现</span></button>
      <button :class="{ active: view === 'shelf' && category !== 'local' }" :aria-current="view === 'shelf' && category !== 'local' ? 'page' : undefined" @click="navigate('shelf')"><ReaderIcon name="shelf" /><span>书架</span></button>
      <button :class="{ active: view === 'shelf' && category === 'local' }" :aria-current="view === 'shelf' && category === 'local' ? 'page' : undefined" @click="navigate('shelf', true)"><ReaderIcon name="folder" /><span>本地</span></button>
      <button :class="{ active: view === 'sources' }" :aria-current="view === 'sources' ? 'page' : undefined" @click="navigate('sources')"><ReaderIcon name="settings" /><span>书源</span></button>
    </nav>
    <ReaderSheet v-model:open="importOpen" title="导入书籍"><ArchiveSection title="把故事留在手边" code="LOCAL / IMPORT" subtitle="支持 Markdown、TXT 和 EPUB，可一次导入多本。" /><label class="reader-import-encoding">TXT 编码<select v-model="txtEncoding"><option value="auto">自动识别</option><option value="utf-8">UTF-8</option><option value="gb18030">GB18030</option><option value="big5">Big5</option></select></label><button class="reader-primary reader-full-button" @click="fileInput?.click()"><ReaderIcon name="plus" />选择本地书籍</button></ReaderSheet>
    <ReaderSheet v-model:open="optionsOpen" title="显示与筛选">
      <fieldset class="reader-choice-group"><legend>视图</legend><div><button v-for="(label, key) in { shelf: '立体书架 + 列表', list: '仅列表', grid: '宫格' }" :key="key" :class="{ active: layout === key }" :aria-pressed="layout === key" @click="layout = key">{{ label }}</button></div></fieldset>
      <fieldset class="reader-choice-group"><legend>分类</legend><div><button v-for="(label, key) in categories" :key="key" :class="{ active: category === key }" :aria-pressed="category === key" @click="category = String(key)">{{ label }}</button></div></fieldset>
      <fieldset class="reader-choice-group"><legend>阅读状态</legend><div><button v-for="(label, key) in { all: '全部', unread: '未读', reading: '阅读中' }" :key="key" :class="{ active: readingFilter === key }" :aria-pressed="readingFilter === key" @click="readingFilter = key">{{ label }}</button></div></fieldset>
      <fieldset class="reader-choice-group"><legend>排列顺序</legend><div><button v-for="(label, key) in { recentRead: '最近阅读', recentAdded: '最近加入', title: '书名' }" :key="key" :class="{ active: sort === key }" :aria-pressed="sort === key" @click="sort = key">{{ label }}</button></div></fieldset>
    </ReaderSheet>
    <ReaderSheet v-model:open="bookMenuOpen" :title="activeBook?.title || '书籍操作'"><template v-if="activeBook"><RouterLink class="reader-sheet-link" :to="'/read/book/' + activeBook.id + '/chapter/' + activeBook.currentChapter"><ReaderIcon name="book" />继续阅读<ReaderIcon name="next" /></RouterLink><RouterLink class="reader-sheet-link" :to="'/read/book/' + activeBook.id"><ReaderIcon name="list" />书籍详情与目录<ReaderIcon name="next" /></RouterLink></template></ReaderSheet>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import ReaderIcon from './components/ReaderIcon.vue'
import ReaderCover from './components/ReaderCover.vue'
import ReaderSheet from './components/ReaderSheet.vue'
import ArchiveSection from './components/ArchiveSection.vue'
import ArchiveShelf from './components/ArchiveShelf.vue'
import type { BookSource, LibraryBook, OnlineSearchResult } from './types'
import { syncDefaultBooks } from './services/defaultBooks'
import { parseReaderFile } from './services/importBook'
import { createOnlineBook, normalizeSources, searchSource } from './services/sourceEngine'
import { listBooks, loadSources, saveBook, saveSources } from './services/storage'
import { guideBook } from './data/guide'
import { sourceTemplate } from './data/sourceTemplate'
import bundledSoNovelSources from './data/soNovelSources.json'

type View = 'shelf' | 'search' | 'sources'
const view = ref<View>('shelf')
const books = ref<LibraryBook[]>([])
const importOpen = ref(false), optionsOpen = ref(false), shelfSearchOpen = ref(false)
const shelfKeyword = ref(''), category = ref('all'), readingFilter = ref('all'), sort = ref('recentRead')
const layout = ref<'shelf' | 'list' | 'grid'>('shelf')
const activeBook = ref<LibraryBook>(), bookMenuOpen = ref(false)
const pageTitle = computed(() => view.value === 'shelf' ? (category.value === 'local' ? '本地' : '书架') : view.value === 'search' ? '发现' : '书源')
const pageCode = computed(() => view.value === 'shelf' ? (category.value === 'local' ? '03 / LOCAL ARCHIVE' : '02 / PERSONAL ARCHIVE') : view.value === 'search' ? '01 / DISCOVERY' : '04 / BOOK SOURCES')
const visibleBooks = computed(() => {
  const query = shelfKeyword.value.trim().toLocaleLowerCase()
  const filtered = books.value.filter(book => {
    const read = book.currentChapter > 0 || book.currentOffset > 0
    return (!query || (book.title + book.author).toLocaleLowerCase().includes(query))
      && (category.value === 'all' || (category.value === 'local' ? book.format !== 'online' : book.format === category.value))
      && (readingFilter.value === 'all' || (readingFilter.value === 'unread' ? !read : read))
  })
  return filtered.sort((a, b) => sort.value === 'title' ? a.title.localeCompare(b.title, 'zh-CN') : sort.value === 'recentAdded' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt)
})
const categories: Record<string, string> = { all: '全部书籍', local: '本地书籍', txt: 'TXT', epub: 'EPUB', md: 'Markdown', online: '在线书籍' }
function openBookMenu(book: LibraryBook) { activeBook.value = book; bookMenuOpen.value = true }
function readingLabel(book: LibraryBook) { return book.currentChapter || book.currentOffset ? (book.currentChapter + 1) + '/' + book.chapters.length : '未读' }
function navigate(next: View, local = false) { view.value = next; if (next === 'shelf') category.value = local ? 'local' : 'all'; window.scrollTo({ top: 0 }) }
const loadingShelf = ref(true)
const sources = ref<BookSource[]>(loadSources())
const fileInput = ref<HTMLInputElement>()
const txtEncoding = ref('auto')
const notice = ref('')
const noticeError = ref(false)
const keyword = ref('')
const searching = ref(false)
const results = ref<OnlineSearchResult[]>([])
const sourceReports = ref<string[]>([])
const addingId = ref('')
const sourceJson = ref('')
const sourceUrl = ref('https://raw.githubusercontent.com/freeok/so-novel/main/bundle/rules/main.json')
const loadingSourceUrl = ref(false)
const bundledSourceCount = bundledSoNovelSources.length
const enabledSourceCount = computed(() => sources.value.filter((source) => source.enabled && source.search).length)

onMounted(async () => {
  try {
    books.value = await listBooks()
    if (!books.value.some((book) => book.id === guideBook.id)) await saveBook(structuredClone(guideBook))
    const failures = await syncDefaultBooks(books.value)
    books.value = await listBooks()
    if (failures.length) setNotice(`以下默认书籍暂时无法加载：${failures.join('、')}。刷新页面可以重试。`, true)
  } catch (cause) {
    setNotice(cause instanceof Error ? cause.message : '书架读取失败，请刷新页面重试。', true)
  } finally {
    loadingShelf.value = false
  }
})

function setNotice(message: string, error = false) {
  notice.value = message
  noticeError.value = error
}

async function importFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  if (!files.length) return
  importOpen.value = false
  let imported = 0
  for (const file of files) {
    try {
      const book = await parseReaderFile(file, txtEncoding.value)
      await saveBook(book)
      imported += 1
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : `${file.name} 导入失败。`, true)
    }
  }
  input.value = ''
  books.value = await listBooks()
  if (imported) setNotice(`已导入 ${imported} 本书，共解析 ${books.value.reduce((sum, book) => sum + book.chapters.length, 0)} 个章节。`)
}

async function searchBooks() {
  const activeSources = sources.value.filter((source) => source.enabled && source.search)
  if (!activeSources.length) { view.value = 'sources'; setNotice('请先添加并启用至少一个支持搜索的书源。', true); return }
  searching.value = true
  results.value = []
  sourceReports.value = []
  const settled = await Promise.allSettled(activeSources.map(async (source) => ({ source, books: await searchSource(source, keyword.value) })))
  settled.forEach((entry, index) => {
    const source = activeSources[index]
    if (entry.status === 'fulfilled') {
      results.value.push(...entry.value.books)
      sourceReports.value.push(`${source.name} · ${entry.value.books.length} 条`)
    } else sourceReports.value.push(`${source.name} · 访问失败`)
  })
  searching.value = false
  setNotice(results.value.length ? `找到 ${results.value.length} 条结果。` : '没有解析到结果，请检查书源、网络或 CORS 代理。', !results.value.length)
}

async function addOnlineBook(result: OnlineSearchResult) {
  const source = sources.value.find((item) => item.id === result.sourceId)
  if (!source) return
  addingId.value = result.id
  try {
    const book = await createOnlineBook(result, source)
    await saveBook(book)
    books.value = await listBooks()
    setNotice(`《${book.title}》已加入书架，解析到 ${book.chapters.length} 章。`)
  } catch (cause) {
    setNotice(cause instanceof Error ? cause.message : '书籍解析失败。', true)
  } finally { addingId.value = '' }
}

function importSources() {
  try {
    const imported = normalizeSources(JSON.parse(sourceJson.value))
    storeImportedSources(imported)
    sourceJson.value = ''
    setNotice(`已导入 ${imported.length} 个书源。`)
  } catch (cause) { setNotice(cause instanceof Error ? cause.message : '书源 JSON 无法解析。', true) }
}

function importBundledSources() {
  try {
    const imported = normalizeSources(structuredClone(bundledSoNovelSources))
    storeImportedSources(imported)
    setNotice(`已导入 ${imported.length} 个内置书源，可前往“在线搜书”使用。`)
  } catch (cause) { setNotice(cause instanceof Error ? cause.message : '内置书源读取失败。', true) }
}

async function importSourcesFromUrl() {
  loadingSourceUrl.value = true
  try {
    const response = await fetch(sourceUrl.value)
    if (!response.ok) throw new Error(`远程书源返回 HTTP ${response.status}。`)
    const imported = normalizeSources(await response.json())
    storeImportedSources(imported)
    setNotice(`已从远程地址导入 ${imported.length} 个书源。`)
  } catch (cause) { setNotice(cause instanceof Error ? cause.message : '远程书源读取失败。', true) }
  finally { loadingSourceUrl.value = false }
}

function storeImportedSources(imported: BookSource[]) {
  const merged = new Map(sources.value.map((source) => [source.id, source]))
  imported.forEach((source) => merged.set(source.id, source))
  sources.value = Array.from(merged.values())
  saveSources(sources.value)
}

function toggleSource(id: string) {
  const source = sources.value.find((item) => item.id === id)
  if (source) source.enabled = !source.enabled
  saveSources(sources.value)
}

function removeSource(id: string) {
  sources.value = sources.value.filter((source) => source.id !== id)
  saveSources(sources.value)
}

</script>
