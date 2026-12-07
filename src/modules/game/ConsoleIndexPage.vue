<template>
  <main class="site-main game-index console-index">
    <ArcadeTabs section="consoles" />
    <header class="arcade-hero console-hero">
      <div><p class="effects-kicker">YUMO / CLASSIC CONSOLES</p><h1>熟悉的像素。<br><em>未完的冒险。</em></h1><p>从一张卡带，回到那个舍不得关机的下午。<br>{{ library.length }} 款经典游戏，保存快乐，下次接着玩。</p></div>
      <div class="console-hero-art" aria-hidden="true"><img :src="base + 'games/retro-console/cover.svg'" alt=""><span>INSERT A LITTLE JOY.</span></div>
    </header>
    <div class="arcade-filterbar console-filterbar">
      <div class="arcade-filters" role="group" aria-label="主机类型"><button v-for="filter in filters" :key="filter.id" :class="{ active: selected === filter.id }" :aria-pressed="selected === filter.id" @click="selected = filter.id">{{ filter.label }}</button></div>
      <div class="console-list-actions"><span>{{ String(filtered.length).padStart(2, '0') }} GAMES</span><button class="glass-button" :disabled="loading || importing" @click="fileInput?.click()">{{ importing ? '正在导入…' : '＋ 导入游戏' }}</button></div>
    </div>
    <p v-if="message" class="console-notice" :class="{ error: error }" :role="error ? 'alert' : 'status'">{{ message }}</p>
    <p v-if="loading" class="console-empty" role="status">正在打开游戏收藏…</p>
    <section v-else-if="filtered.length" class="game-list console-game-list" aria-label="经典主机游戏列表">
      <div v-for="rom in filtered" :key="rom.id" class="console-card-wrap">
        <GameCard :game="romCard(rom)" :to="`/consoles/${rom.id}`" :action="saved[rom.id] ? '继续冒险 ↗' : '开始游玩 ↗'" />
        <div v-if="!rom.path" class="console-local-meta"><span>本机收藏</span><button :disabled="importing" @click="remove(rom)">移除卡带</button></div>
      </div>
    </section>
    <div v-else class="console-empty"><h2>下一场冒险，等你放入卡带。</h2><p>这里还没有{{ selected === 'gba' ? ' GBA' : selected === 'nes' ? ' FC / NES' : '' }} 游戏。导入 .gba、.nes 或 .fc 文件，就会出现在列表里。</p><button class="glass-button" :disabled="importing" @click="fileInput?.click()">导入我的游戏</button></div>
    <div class="arcade-note"><span>✳ 收藏经典，随时续玩。</span><span>支持全屏 · 自定义按键 · 进度导入导出</span></div>
    <p class="console-storage-note">导入的游戏与进度保存在当前浏览器。移除卡带会保留进度，清理浏览器数据前请先导出备份。</p>
    <input ref="fileInput" hidden type="file" accept=".gba,.nes,.fc" multiple @change="importGames">
  </main>
</template>
<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
import ArcadeTabs from './components/ArcadeTabs.vue'
import GameCard from './components/GameCard.vue'
import { mergeLibrary, romCard } from './games/retro-console/library'
import { readRom, type Rom } from './games/retro-console/model'
import { deleteRom, getSave, listRoms, putRom } from './games/retro-console/storage'
import './console-library.css'

const base = import.meta.env.BASE_URL
const local = shallowRef<Rom[]>([]), saved = ref<Record<string, number>>({})
const loading = ref(true), importing = ref(false), message = ref(''), error = ref(false), selected = ref('all')
const fileInput = ref<HTMLInputElement | null>(null)
const filters = [{ id: 'all', label: '全部游戏' }, { id: 'gba', label: 'GBA' }, { id: 'nes', label: 'FC / NES' }]
const library = computed(() => mergeLibrary(local.value))
const filtered = computed(() => library.value.filter(rom => selected.value === 'all' || rom.system === selected.value))
async function refresh() {
  local.value = await listRoms()
  const entries = await Promise.all(library.value.map(async rom => [rom.id, (await getSave(rom.id))?.current.updatedAt || 0] as const))
  saved.value = Object.fromEntries(entries)
}
function showError(reason: unknown) { error.value = true; message.value = reason instanceof Error ? reason.message : String(reason) }
async function importGames(event: Event) {
  const input = event.target as HTMLInputElement, files = Array.from(input.files || []); input.value = ''
  if (!files.length || importing.value) return
  importing.value = true; error.value = false
  try {
    let count = 0
    const failures: string[] = []
    for (const file of files) {
      try {
        const rom = await readRom(file)
        if (!library.value.some(item => item.id === rom.id)) await putRom(rom)
        count++
      } catch (reason) { failures.push(`${file.name}：${(reason as Error).message}`) }
    }
    await refresh(); selected.value = 'all'; error.value = failures.length > 0
    message.value = `已处理 ${count} 张卡带，相同游戏自动合并。${failures.join('；')}`
  } catch (reason) { showError(reason) } finally { importing.value = false }
}
async function remove(rom: Rom) {
  importing.value = true
  try { await deleteRom(rom.id); await refresh(); error.value = false; message.value = '卡带已移除，进度仍保留。再次导入相同文件即可续玩。' }
  catch (reason) { showError(reason) } finally { importing.value = false }
}
onMounted(async () => { try { await refresh() } catch (reason) { showError(reason) } finally { loading.value = false } })
</script>
