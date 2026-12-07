<template>
  <section ref="host" class="retro" :class="{ 'retro-expanded': webFullscreen || nativeFullscreen }" aria-label="经典主机游戏厅">
    <header class="retro-top"><div><span class="retro-eyebrow">YUMO / CARTRIDGE CLUB</span><h2>{{ rom.system === 'gba' ? 'GBA' : 'FC / NES' }}<span>把快乐，接着玩。</span></h2></div><RouterLink class="retro-game-return" to="/consoles">← 经典主机列表</RouterLink><span class="retro-led">{{ statusLabel }}</span></header>
    <div class="retro-layout">
      <main class="retro-player">
        <div class="retro-now"><span>{{ rom.title }}</span><small>{{ rom.system === 'nes' ? 'FC / NES' : 'GBA' }} · 像素原比例</small></div>
        <div ref="screen" class="retro-screen" tabindex="0" aria-label="游戏操作区，点击后使用键盘" @pointerdown="focusGame">
          <iframe v-if="frameUrl" ref="frame" :key="session" :src="frameUrl" title="经典主机游戏画面" allow="autoplay; fullscreen" allowfullscreen />
          <div v-if="!active" class="retro-welcome"><div class="retro-pixel">✦</div><strong>{{ rom.title }}</strong><span>{{ saved[rom.id] ? '上次的冒险，还在这里等你。' : '准备好，就出发。' }}</span><button class="retro-launch" :disabled="busy" @click="run(() => openGame(rom))">{{ saved[rom.id] ? '继续游戏' : '开始游戏' }} ▶</button></div>
          <div v-else-if="!ready" class="retro-screen-message"><strong>{{ failed ? '暂时无法启动' : '正在装入卡带…' }}</strong><span>{{ failed ? '请查看下方提示，可重试或重新选择游戏。' : '首次启动需要加载本地模拟器核心' }}</span><button v-if="failed" :disabled="busy" @click="run(() => openGame(active!))">重试</button></div>
          <button v-else-if="paused && !settingsOpen" class="retro-resume" :disabled="busy" @click="run(togglePause)"><strong>Ⅱ 已暂停</strong><span>点击继续 · {{ keyLabel(keys.pause!) }}</span></button>
          <div v-if="settingsOpen" class="retro-settings" role="dialog" aria-label="键盘设置" @keydown.stop="settingKey">
            <div class="retro-settings-title"><h3>键盘设置 <small>{{ settingsSystem.toUpperCase() }}</small></h3><button @click="closeSettings">完成</button></div>
            <p>点击按键，再按下新键。Esc 取消；设置自动保存在本机。</p>
            <div class="retro-key-grid"><button v-for="action in availableActions" :key="action.id" :class="{ listening: binding === action.id }" @click="binding = action.id"><span>{{ action.label }}</span><kbd>{{ binding === action.id ? '请按键…' : keyLabel(keys[action.id]!) }}</kbd></button></div>
            <p v-if="bindingError" role="alert" class="retro-error">{{ bindingError }}</p>
            <button @click="resetKeys">恢复默认按键</button><small class="retro-pad-note">实体手柄：待加入</small>
          </div>
        </div>
        <div class="retro-toolbar">
          <button :disabled="!ready || busy" @click="run(togglePause)">{{ paused ? '▶ 继续' : 'Ⅱ 暂停' }}</button>
          <button :disabled="!ready || busy" @click="run(() => saveCurrent(true))">保存进度</button>
          <button :disabled="!active || busy || (!ready && !saved[active.id])" @click="run(exportCurrent)">导出进度</button>
          <button :disabled="!ready || busy" @click="saveInput?.click()">导入进度</button>
          <button :disabled="busy" @click="run(openSettings)">键盘设置</button>
          <button :disabled="!ready || busy" @click="toggleMute">{{ muted ? '开启声音' : '静音' }}</button>
          <button @click="toggleWebFullscreen">{{ webFullscreen ? '退出网页全屏' : '网页全屏' }}</button>
          <button @click="systemFullscreen">{{ nativeFullscreen ? '退出系统全屏' : '系统全屏' }}</button>
        </div>
        <div class="retro-touch" :class="{ 'is-nes': active?.system === 'nes' }" aria-label="触屏控制区">
          <div class="retro-dpad"><button v-for="b in buttons.slice(0, 4)" :key="b.id" :class="b.id" :disabled="!ready || paused || inputBlocked || settingsOpen" :aria-label="b.label" @pointerdown.prevent="touchDown($event, b.id)" @pointerup="touchUp" @pointercancel="touchUp" @lostpointercapture="touchUp">{{ directionLabels[b.id] }}</button></div>
          <div class="retro-center-buttons"><button v-for="b in buttons.slice(8)" :key="b.id" :disabled="!ready || paused || inputBlocked || settingsOpen" @pointerdown.prevent="touchDown($event, b.id)" @pointerup="touchUp" @pointercancel="touchUp" @lostpointercapture="touchUp">{{ b.label }}</button></div>
          <div class="retro-action-buttons"><button v-for="b in buttons.slice(4, active?.system === 'nes' ? 6 : 8)" :key="b.id" :class="b.id" :disabled="!ready || paused || inputBlocked || settingsOpen" @pointerdown.prevent="touchDown($event, b.id)" @pointerup="touchUp" @pointercancel="touchUp" @lostpointercapture="touchUp">{{ b.label }}</button></div>
        </div>
        <div class="retro-progress"><span>{{ saveLabel }}</span><div><button :disabled="!ready || busy || !currentRow?.previous" @click="run(restorePrevious)">恢复导入前备份</button><button :disabled="!ready || busy" @click="run(restartGame)">重新开机</button></div></div>
        <p v-if="message" class="retro-message" :class="{ 'retro-error': errorMessage }" :role="errorMessage ? 'alert' : 'status'">{{ message }}</p>
        <p class="retro-footnote">每 15 秒自动保存，暂停及切换游戏时保存。离开前可导出备份；清理浏览器数据会删除本机卡带和进度。</p>
      </main>
    </div>
    <input ref="saveInput" hidden type="file" accept=".yumosave,application/json" @change="importSave">
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { RouterLink, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { actions, bindKey, buttons, cores, defaultKeys, digest, ENGINE, exportProgress, importProgress, keyLabel, type Rom, type SaveRow, type Snapshot, type System } from './model'
import { getSave, writeSave } from './storage'
import { PlayerBridge } from './bridge'
import './retro.css'

const directionLabels: Record<string, string> = { up: '↑', down: '↓', left: '←', right: '→' }
const props = defineProps<{ rom: Rom }>()
const base = `${import.meta.env.BASE_URL}games/retro-console/`
const host = ref<HTMLElement | null>(null), screen = ref<HTMLElement | null>(null), frame = ref<HTMLIFrameElement | null>(null)
const saveInput = ref<HTMLInputElement | null>(null)
const active = shallowRef<Rom | null>(null), currentRow = shallowRef<SaveRow>()
const saved = ref<Record<string, number>>({}), busy = ref(false), ready = ref(false), failed = ref(false), paused = ref(true), muted = ref(false)
const inputBlocked = ref(false)
const message = ref(''), errorMessage = ref(false), frameUrl = ref(''), session = ref(0), revision = ref(0)
const webFullscreen = ref(false), nativeFullscreen = ref(false), settingsOpen = ref(false), binding = ref(''), bindingError = ref('')
const settingsSystem = computed<System>(() => props.rom.system)
const mappings = ref<Record<System, Record<string, string>>>({ gba: { ...defaultKeys }, nes: { ...defaultKeys } })
const keys = computed(() => mappings.value[settingsSystem.value])
const availableActions = computed(() => actions.filter(a => settingsSystem.value !== 'nes' || !['l', 'r'].includes(a.id)))
const statusLabel = computed(() => busy.value ? '处理中' : ready.value ? paused.value ? '已暂停' : '正在运行' : 'READY TO PLAY')
const saveLabel = computed(() => active.value && saved.value[active.value.id] ? `已保存 · ${new Date(saved.value[active.value.id]!).toLocaleString('zh-CN')}` : '进度将保存在当前浏览器')
let bridge: PlayerBridge | null = null, interval: ReturnType<typeof setInterval>, disposed = false, restoreOnClose = false
let oldOverflow = '', saveBlocked = false, startingBackup = false
const held = new Map<string, string>()
function notice(text: string, error = false) { message.value = text; errorMessage.value = error }
async function run(task: () => Promise<unknown>) {
  if (busy.value) return
  busy.value = true
  try { await task() } catch (error) { notice(error instanceof Error ? error.message : String(error), true) }
  finally { busy.value = false }
}
async function refresh() {
  const row = await getSave(props.rom.id)
  if (row) saved.value[props.rom.id] = row.current.updatedAt
}
async function openGame(rom: Rom, fresh = false) {
  if (ready.value && !saveBlocked) await saveCurrent(false)
  else if (ready.value && saveBlocked && !confirm('当前游戏的自动保存已停止。重新打开将使用最近成功保存的进度，是否继续？')) return
  releaseAll(); bridge?.close(); bridge = null; ready.value = false; failed.value = false; paused.value = true
  settingsOpen.value = false; frameUrl.value = ''; active.value = rom; session.value++; saveBlocked = false
  notice('正在读取游戏与进度…')
  try {
    const row = await getSave(rom.id)
    currentRow.value = row; revision.value = row?.current.revision || 0; startingBackup = fresh && !!row
    if (!fresh && row && (row.current.engine !== ENGINE || row.current.core !== cores[rom.system])) throw new Error('本机进度的模拟器版本不兼容，请先导出备份。')
    const response = rom.blob || await fetch(base + 'roms/' + rom.path).then(r => { if (!r.ok) throw new Error('无法读取项目游戏文件。'); return r.blob() })
    if (!response) throw new Error('无法读取游戏文件。')
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (await digest(bytes) !== rom.id) throw new Error('游戏文件已更改，请刷新游戏库后重试。')
    await nextTick()
    const booted = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('播放器未就绪，请检查本地模拟器文件并重试。')), 75000)
      bridge = new PlayerBridge(() => frame.value, data => {
        if (data.event === 'ready') {
          bridge!.request('load', { rom: bytes, hash: rom.id, system: rom.system, snapshot: !fresh ? row?.current : undefined, sram: fresh ? row?.current.sram : undefined, muted: muted.value }, 70000).then(() => { clearTimeout(timeout); resolve() }, error => { clearTimeout(timeout); reject(error) })
        } else if (data.event === 'key') handleKey(data.code, data.down, data.repeat)
        else if (data.event === 'release') releaseAll()
        else if (data.event === 'error') {
          if (!ready.value) { clearTimeout(timeout); reject(new Error(data.error)) }
          else { paused.value = true; saveBlocked = true; bridge?.send('pause'); notice(`游戏运行错误：${data.error}。请导出已保存进度后重新打开。`, true) }
        }
      })
      frameUrl.value = base + 'player.html#' + bridge.token
    })
    await booted
    if (disposed) return
    ready.value = true
    if (!document.hidden) { await bridge!.request('resume'); paused.value = false; focusGame() }
    notice(row && !fresh ? '已恢复上次游玩的进度。' : '卡带已就绪。点击画面后可使用键盘，或使用下方触屏按键。')
    navigator.storage?.persist?.().catch(() => {})
  } catch (error) { failed.value = true; ready.value = false; closeBridge(); frameUrl.value = ''; throw error }
}
function closeBridge() { bridge?.close(); bridge = null }
async function saveCurrent(feedback = false) {
  if (!active.value || !ready.value || !bridge) return
  if (saveBlocked) throw new Error('自动保存已停止，以保护现有进度。请导出当前或已保存进度后重新打开游戏。')
  const snapshot = await bridge.request<Snapshot>('capture')
  try {
    const next = await writeSave(active.value, snapshot, revision.value, startingBackup)
    currentRow.value = { id: active.value.id, current: next, previous: startingBackup ? currentRow.value?.current : currentRow.value?.previous }
    startingBackup = false; revision.value = next.revision; saved.value[active.value.id] = next.updatedAt
    if (feedback) notice('当前进度已保存。')
  } catch (error) { saveBlocked = true; paused.value = true; bridge.send('pause'); throw error }
}
async function togglePause() {
  if (!ready.value || !bridge) return
  if (paused.value) { await bridge.request('resume'); paused.value = false; focusGame() }
  else { releaseAll(); await bridge.request('pause'); paused.value = true; await saveCurrent() }
}
function focusGame() { if (ready.value && !settingsOpen.value) frame.value?.contentWindow?.focus() }
function releaseAll() { held.clear(); if (ready.value) bridge?.send('release') }
function input(source: string, action: string, down: boolean) {
  const button = buttons.find(b => b.id === action)
  if (!button || !ready.value || (down && (paused.value || inputBlocked.value || settingsOpen.value))) return
  if (down) { if (held.has(source)) return; held.set(source, action) }
  else held.delete(source)
  bridge?.send('input', { index: button.index, down: down || [...held.values()].includes(action) })
}
function touchDown(event: PointerEvent, action: string) { (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); input('touch' + event.pointerId, action, true) }
function touchUp(event: PointerEvent) { const source = 'touch' + event.pointerId; const action = held.get(source); if (action) input(source, action, false) }
function handleKey(code: string, down: boolean, repeat = false) {
  if (binding.value) { if (down && !repeat) setBinding(code); return }
  if (code === 'Escape' && down) { if (settingsOpen.value) closeSettings(); else if (webFullscreen.value) toggleWebFullscreen(); return }
  if (settingsOpen.value) return
  const action = Object.keys(keys.value).find(k => keys.value[k] === code)
  if (!action) return
  if (!down) { input(code, action, false); return }
  if (repeat) return
  if (action === 'fullscreen') toggleWebFullscreen()
  else if (action === 'pause') void run(togglePause)
  else if (action === 'save') void run(() => saveCurrent(true))
  else input(code, action, true)
}
function keyEvent(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey || settingsOpen.value || !host.value?.contains(document.activeElement)) return
  if (Object.values(keys.value).includes(event.code) || event.code === 'Escape') { event.preventDefault(); handleKey(event.code, event.type === 'keydown', event.repeat) }
}
async function openSettings() {
  restoreOnClose = ready.value && !paused.value
  if (restoreOnClose) await togglePause()
  settingsOpen.value = true; binding.value = ''; bindingError.value = ''
  await nextTick(); host.value?.querySelector<HTMLElement>('.retro-settings button')?.focus()
}
function closeSettings() { binding.value = ''; settingsOpen.value = false; if (restoreOnClose && !saveBlocked) void run(togglePause) }
function settingKey(event: KeyboardEvent) { if (binding.value || event.code === 'Escape') { event.preventDefault(); if (!event.repeat) handleKey(event.code, true) } }
function setBinding(code: string) {
  if (code === 'Escape') { binding.value = ''; bindingError.value = ''; return }
  try { mappings.value[settingsSystem.value] = bindKey(keys.value, binding.value, code); persistKeys(); binding.value = ''; bindingError.value = '' }
  catch (error) { bindingError.value = (error as Error).message }
}
function persistKeys() { try { localStorage.setItem('yumo.retro.keys.v1', JSON.stringify(mappings.value)) } catch { notice('按键已生效，但浏览器未允许保存设置，刷新后会恢复默认。', true) } }
function resetKeys() { mappings.value[settingsSystem.value] = { ...defaultKeys }; binding.value = ''; bindingError.value = ''; persistKeys() }
function toggleMute() { muted.value = !muted.value; bridge?.send('mute', muted.value); focusGame() }
function toggleWebFullscreen() {
  webFullscreen.value = !webFullscreen.value
  if (webFullscreen.value) { oldOverflow = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden' }
  else document.documentElement.style.overflow = oldOverflow
  focusGame()
}
async function systemFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (host.value?.requestFullscreen) await host.value.requestFullscreen()
    else { if (!webFullscreen.value) toggleWebFullscreen(); notice('当前浏览器使用网页全屏模式。') }
    focusGame()
  } catch { if (!webFullscreen.value) toggleWebFullscreen(); notice('已切换为网页全屏。') }
}
function fullscreenChanged() { nativeFullscreen.value = document.fullscreenElement === host.value }
function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000)
}
async function exportCurrent() {
  if (!active.value) return
  let snapshot: Snapshot | undefined, fallback = false
  if (ready.value && bridge) {
    try { snapshot = await bridge.request<Snapshot>('capture') } catch { fallback = true }
  } else fallback = true
  if (!snapshot) snapshot = (await getSave(active.value.id))?.current
  releaseAll()
  if (!snapshot) throw new Error('当前没有可导出的进度。')
  download(await exportProgress(active.value, snapshot), `${active.value.title}-${new Date().toISOString().replace(/[:.]/g, '-')}.yumosave`)
  notice(fallback ? '已导出最近成功保存的进度。' : '已导出当前进度，文件不包含游戏 ROM。')
}
async function applySnapshot(snapshot: Snapshot) {
  if (!active.value || !bridge || !ready.value || saveBlocked) throw new Error('请先重新打开游戏后再导入进度。')
  inputBlocked.value = true
  try {
    const before = await bridge.request<Snapshot>('capture'); releaseAll()
    // Record an exact recoverable checkpoint before changing either core or current save.
    const checkpoint = await writeSave(active.value, before, revision.value)
    revision.value = checkpoint.revision; currentRow.value = { id: active.value.id, current: checkpoint, previous: currentRow.value?.previous }
    await bridge.request('restore', snapshot)
    try {
      const next = await writeSave(active.value, snapshot, revision.value, true)
      revision.value = next.revision; currentRow.value = { id: active.value.id, current: next, previous: checkpoint }; saved.value[active.value.id] = next.updatedAt
    } catch (error) { await bridge.request('restore', before); throw error }
  } finally { inputBlocked.value = false }
}
function importSave(event: Event) {
  const inputEl = event.target as HTMLInputElement, file = inputEl.files?.[0]; inputEl.value = ''
  if (file && active.value) void run(async () => { const snapshot = await importProgress(file, active.value!); await applySnapshot(snapshot); notice('进度导入成功，已保留导入前备份。'); focusGame() })
}
async function restorePrevious() { if (currentRow.value?.previous) { await applySnapshot(currentRow.value.previous); notice('已恢复导入前的进度。'); focusGame() } }
async function restartGame() {
  if (!active.value || !confirm('重新开机会回到游戏标题画面。当前进度会保留为备份，可用“恢复导入前备份”恢复。')) return
  await openGame(active.value, true)
  await saveCurrent(true)
}
function hidden() {
  if (document.hidden) { releaseAll(); if (ready.value && !paused.value) { bridge?.send('pause'); paused.value = true; if (!busy.value && !saveBlocked) void run(() => saveCurrent()) } }
}
function leaving(event: BeforeUnloadEvent) { if (ready.value) { event.preventDefault(); event.returnValue = '' } }
async function saveBeforeLeaving() {
  if (busy.value) { notice('请等待当前操作完成后离开。', true); return false }
  if (!ready.value) return true
  try { busy.value = true; bridge?.send('pause'); paused.value = true; await saveCurrent(); return true }
  catch (error) { notice((error as Error).message, true); return confirm('进度未能写入。确定离开吗？建议取消后先导出备份。') }
  finally { busy.value = false }
}
onBeforeRouteLeave(saveBeforeLeaving)
onBeforeRouteUpdate((to, from) => to.params.id !== from.params.id ? saveBeforeLeaving() : true)
onMounted(() => {
  try {
    const stored = JSON.parse(localStorage.getItem('yumo.retro.keys.v1') || 'null')
    for (const system of ['gba', 'nes'] as const) if (stored?.[system]) {
      const map = { ...defaultKeys, ...stored[system] }
      actions.forEach(action => bindKey(map, action.id, map[action.id])); mappings.value[system] = map
    }
  } catch { notice('无法读取按键设置，已使用默认按键。') }
  void run(refresh)
  window.addEventListener('keydown', keyEvent); window.addEventListener('keyup', keyEvent); window.addEventListener('blur', releaseAll)
  window.addEventListener('beforeunload', leaving); document.addEventListener('visibilitychange', hidden); document.addEventListener('fullscreenchange', fullscreenChanged)
  interval = setInterval(() => { if (ready.value && !paused.value && !busy.value && !saveBlocked) void run(() => saveCurrent()) }, 15000)
})
onBeforeUnmount(() => {
  disposed = true; clearInterval(interval); releaseAll(); bridge?.close()
  window.removeEventListener('keydown', keyEvent); window.removeEventListener('keyup', keyEvent); window.removeEventListener('blur', releaseAll)
  window.removeEventListener('beforeunload', leaving); document.removeEventListener('visibilitychange', hidden); document.removeEventListener('fullscreenchange', fullscreenChanged)
  if (webFullscreen.value) document.documentElement.style.overflow = oldOverflow
  if (nativeFullscreen.value) void document.exitFullscreen().catch(() => {})
})
</script>
