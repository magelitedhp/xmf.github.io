<template>
  <nav class="arcade-sections" aria-label="游戏分区">
    <RouterLink to="/games" :aria-current="section === 'games' ? 'page' : undefined" :class="{ selected: section === 'games' }"><span>01</span> 游戏厅 <small>BROWSER GAMES</small></RouterLink>
    <RouterLink to="/consoles" :aria-current="section === 'consoles' ? 'page' : undefined" :class="{ selected: section === 'consoles' }"><span>02</span> 经典主机 <small>GBA / FC</small></RouterLink>
  </nav>
</template>
<script setup lang="ts">
import { RouterLink } from 'vue-router'
defineProps<{ section: 'games' | 'consoles' }>()
</script>
<style scoped>
.arcade-sections{display:flex;gap:10px;margin:0 0 24px;padding:7px;border:1px solid #c5d1e2;background:#ffffff70;border-radius:16px}.arcade-sections a{display:flex;align-items:center;gap:12px;flex:1;padding:16px 20px;text-decoration:none;color:#76849c;border-radius:11px;font-size:15px;transition:background .2s,color .2s}.arcade-sections a.selected{background:#435875;color:white;box-shadow:0 4px 12px #354c7220}.arcade-sections a:not(.selected):hover{background:#e4eaf5}.arcade-sections span{font:10px var(--font-mono);opacity:.65}.arcade-sections small{font:9px var(--font-mono);letter-spacing:1.2px;margin-left:auto;opacity:.65}.arcade-sections a:focus-visible{outline:3px solid #748ec6;outline-offset:2px}@media(max-width:600px){.arcade-sections a{padding:13px 10px;gap:8px;font-size:13px}.arcade-sections small{display:none}}
</style>
