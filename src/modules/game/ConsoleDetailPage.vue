<template>
  <main class="site-main game-main console-detail">
    <RouterLink class="post-back" to="/consoles">← 返回经典主机列表</RouterLink>
    <p v-if="loading" class="console-empty" role="status">正在读取卡带…</p>
    <template v-else-if="rom && card">
      <section class="game-heading console-game-heading">
        <img :src="base + card.cover" :alt="`${card.name} 封面`" />
        <div><p class="effects-kicker">{{ card.enName }} · {{ card.genre }}</p><h1>{{ card.name }}</h1><p>{{ card.description }}</p><div class="post-tags"><span v-for="tag in card.tags" :key="tag">{{ tag }}</span></div></div>
      </section>
      <RetroConsole :key="rom.id" :rom="rom" />
      <section class="game-notes glass-panel">
        <div><div class="game-note-heading"><span>01</span><h2>把熟悉的手感，找回来。</h2></div><ul>
          <li><span><kbd>↑ ↓ ← →</kbd></span><span>方向移动，X / Z 对应 A / B。</span></li>
          <li><span><kbd>Enter</kbd><kbd>右 Shift</kbd></span><span>Start / Select；GBA 的 L / R 默认使用 A / S。</span></li>
          <li><span><kbd>P</kbd><kbd>F6</kbd><kbd>F</kbd></span><span>暂停、保存进度、网页全屏；在“键盘设置”中可重新绑定。</span></li>
        </ul></div>
        <div><div class="game-note-heading"><span>02</span><h2>这场冒险，下次继续。</h2></div><div class="game-about-copy"><p>每 15 秒及暂停、离开游戏时保存。导出的 .yumosave 可在相同游戏版本间恢复，导入前自动保留备份。</p><p>支持网页全屏、系统全屏和多指触屏。实体手柄待加入。</p><p>进度保存在当前浏览器。清理数据前请导出备份；突然关闭浏览器可能丢失最近 15 秒的进度。</p></div></div>
      </section>
    </template>
    <section v-else class="post-missing glass-panel"><h1>暂时找不到这张卡带</h1><p>{{ error || '这张本机卡带可能已被移除，请回到列表重新导入。' }}</p><RouterLink class="glass-button" to="/consoles">返回经典主机</RouterLink></section>
  </main>
</template>
<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import catalog from 'virtual:retro-catalog'
import RetroConsole from './games/retro-console/RetroConsole.vue'
import { romCard } from './games/retro-console/library'
import type { Rom } from './games/retro-console/model'
import { getRom } from './games/retro-console/storage'
import './console-library.css'
const route = useRoute(), rom = shallowRef<Rom>(), loading = ref(true), error = ref(''), base = import.meta.env.BASE_URL
const card = computed(() => rom.value ? romCard(rom.value) : undefined)
let generation = 0
watch(() => route.params.id, async value => {
  const current = ++generation
  loading.value = true; error.value = ''; rom.value = undefined
  try {
    const id = String(value), found = catalog.find(item => item.id === id) || await getRom(id)
    if (current !== generation) return
    rom.value = found
    if (found) document.title = `${found.title} · 经典主机 · Yumo`
  } catch (reason) { if (current === generation) error.value = (reason as Error).message }
  finally { if (current === generation) loading.value = false }
}, { immediate: true })
</script>
