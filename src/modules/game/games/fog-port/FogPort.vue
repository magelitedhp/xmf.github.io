<template>
  <GameFrame title="雾港禁区" number="06" tone="fog" format="3D / EXTRACTION">
    <section class="fp-shell" :class="[{ 'fp-in-raid': inRaid, 'fp-touch': touch }, `fp-${hud.phase}`]" aria-label="雾港禁区 3D 搜打撤游戏">
      <canvas ref="canvas" class="fp-world" tabindex="0" aria-label="3D 游戏画面，WASD 移动，鼠标或拖动转向，空格跳跃，F 搜索，5 治疗，左键或 J 射击" />
      <div class="fp-vignette" aria-hidden="true" />

      <div v-if="fatal" class="fp-modal"><div class="fp-panel"><h2>图形引擎未能启动</h2><p>{{ fatal }}</p><p>请使用支持 WebGL 2 的浏览器，并启用硬件加速。</p><button class="fp-primary" @click="retry">重试加载</button></div></div>
      <div v-else-if="!ready" class="fp-modal"><div class="fp-panel"><p class="fp-eyebrow">雾港禁区</p><h2>正在准备港区</h2><p>构建地形、装备与行动环境…</p></div></div>

      <template v-else-if="hud.phase === 'menu'">
        <div class="fp-menu">
          <header class="fp-menu-head"><span class="fp-wordmark">FOG PORT<span>雾港禁区</span></span><div class="fp-funds"><small>可用资金</small><strong>₡ {{ money(save.credits) }}</strong></div></header>
          <nav class="fp-tabs" aria-label="行动准备"><button v-for="tab in tabs" :key="tab.id" :class="{ active: menuTab === tab.id }" @click="menuTab = tab.id">{{ tab.name }}</button></nav>

          <div v-if="menuTab === 'deploy'" class="fp-deploy">
            <div class="fp-brief">
              <p class="fp-eyebrow">单人行动 · 港区水电设施</p><h2>带着收获，<br><em>穿过迷雾。</em></h2>
              <p class="fp-lead">进入封锁港区，寻找遗留物资。<br>在最后一班接驳离开前，抵达撤离点。</p>
              <div class="fp-mission"><span>本次委托</span><p>带回电子物资 <b>+250</b></p><p>清除 2 名守卫并撤离 <b>+200</b></p></div>
              <div v-if="save.active" class="fp-resume"><b>有一场未完成的行动</b><p>剩余 {{ timeLabel(save.active.time) }} · 背包 ₡ {{ money(bagValue(save.active.bag)) }}</p><button class="fp-primary" @click="game?.continueRaid()">继续行动</button></div>
              <template v-else>
                <div class="fp-kits" role="group" aria-label="选择行动装备"><button v-for="kit in KITS" :key="kit.id" :class="{ selected: selectedKit === kit.id }" :aria-pressed="selectedKit === kit.id" :disabled="save.credits < kit.cost" @click="selectedKit = kit.id"><span>{{ kit.name }}<small>{{ kit.weapon }}</small></span><b>{{ kit.cost ? `₡ ${kit.cost}` : '免费补给' }}</b></button></div>
                <p class="fp-kit-detail">{{ kitById(selectedKit).description }} · {{ kitById(selectedKit).armor }} 护甲 · 2 个医疗包</p>
                <button class="fp-primary fp-deploy-button" @click="game?.start(selectedKit)">进入封锁区 <span>10 分钟行动</span></button>
                <p class="fp-risk">撤离后物资进入仓库；行动失败会损失本局装备和战利品。</p>
              </template>
            </div>
            <aside class="fp-sector"><span class="fp-sector-label">行动区域</span><h3>潮汐工业港</h3><p>仓库 · 供电车间 · 观测站</p><div class="fp-sector-stats"><span><b>3</b>撤离路线</span><span><b>12</b>物资点</span></div><div class="fp-sector-bottom"><span>已撤离 {{ save.extracts }} / {{ save.runs }}</span><span>最佳 ₡ {{ money(save.best) }}</span></div></aside>
          </div>

          <div v-else-if="menuTab === 'stash'" class="fp-storage">
            <div class="fp-section-head"><div><h2>物资仓库</h2><p>{{ save.stash.length }} 件物资 · 总价值 ₡ {{ money(bagValue(save.stash)) }}</p></div><button :disabled="!save.stash.length" class="fp-primary" @click="sellAll">全部出售</button></div>
            <p v-if="!save.stash.length" class="fp-empty">成功撤离后，战利品会送到这里。出售物资可以购买下一次行动的装备。</p>
            <div class="fp-item-grid"><button v-for="(id, index) in save.stash" :key="`${id}-${index}`" class="fp-item" :class="`tier-${itemById(id).tier}`" @click="sell(index)"><span class="fp-item-symbol">{{ itemById(id).kind === 'tech' ? '▥' : itemById(id).kind === 'relic' ? '◇' : '▦' }}</span><b>{{ itemById(id).name }}</b><span>出售 ₡ {{ money(itemById(id).value) }}</span></button></div>
            <div class="fp-save-tools"><button @click="exportSave">导出存档</button><button :disabled="!!save.active" @click="importEl?.click()">导入存档</button><small>进度保存在当前浏览器。导出文件可用于备份或换设备。</small></div>
            <input ref="importEl" type="file" accept="application/json,.json" hidden @change="importSave" />
          </div>

          <div v-else class="fp-guide"><h2>行动手册</h2><div class="fp-guide-grid"><div><h3>搜索与撤离</h3><p>靠近物资箱按 F 搜索，点击物品装入背包。背包共 12 格，可以丢弃物资腾出空间。到撤离点按 F，留在信号区等待倒计时。</p><h3>三条撤离路线</h3><p>南岸接驳点在开局 45 秒后开放。东侧货运闸需要启动供电车间发电机。北侧检修通道允许携带最多 6 格物资。</p></div><div><h3>键鼠操作</h3><p>WASD 移动，Shift 冲刺，空格跳跃。鼠标转向，左键或 J 射击，右键瞄准。R 换弹，5 使用医疗包，F 搜索与交互，Tab 打开背包，P 暂停。</p><h3>触屏与保存</h3><p>左摇杆移动，拖动画面转向，使用右侧按钮射击和交互。横屏视野更宽。离开页面或暂停会保存进度，返回后可继续行动。</p></div></div><p class="fp-guide-note">基础侦察装备免费。穿过掩体可避开守卫视线，奔跑和枪声会引起警戒。头部命中造成更高伤害。</p><button class="fp-primary" @click="menuTab = 'deploy'">准备行动</button></div>
          <p v-if="store?.warning" class="fp-warning">{{ store.warning }}</p>
        </div>
      </template>

      <template v-else-if="inRaid">
        <div class="fp-hud">
          <div class="fp-raid-top"><div class="fp-location"><span>FOG PORT</span><b>{{ locationName }}</b><small>搜集物资并安全撤离</small></div><div class="fp-clock" :class="{ urgent: hud.seconds < 90 }"><small>撤离窗口</small><strong>{{ timeLabel(hud.seconds) }}</strong></div><button class="fp-pause" aria-label="暂停行动" @click="game?.pause()">Ⅱ</button></div>
          <div class="fp-map-wrap"><canvas ref="mapCanvas" width="180" height="180" aria-label="港区地图，圆点为你的位置，绿色方框为撤离点" /><div><span>绿色标记 · 撤离点</span><span>{{ hud.power ? '供电已恢复' : '东闸断电' }}</span></div></div>
          <div class="fp-crosshair" :class="{ aiming: hud.aiming, hit: hud.hit > 0 }" aria-hidden="true"><i /><i /><i /><i /></div>
          <div v-if="hud.prompt || hud.action" class="fp-interact"><template v-if="hud.action"><span>{{ hud.action }}</span><progress :value="hud.progress" max="1" /></template><template v-else><kbd>F</kbd><span>{{ hud.prompt }}</span></template></div>
          <div class="fp-bottom"><div class="fp-vitals"><div><b>{{ hud.hp }}</b><span>生命</span><i class="fp-health-track"><i :style="{ width: `${hud.hp}%` }" /></i></div><div><b>{{ hud.armor }}</b><span>护甲</span><small>医疗包 {{ hud.meds }}</small></div><progress :value="hud.stamina" max="100" aria-label="体力" /></div><div class="fp-carry"><span>背包 {{ bagSlots(hud.bag) }} / {{ BAG_CAPACITY }}</span><b>₡ {{ money(hud.value) }}</b></div><div class="fp-ammo"><small>{{ activeWeapon }}</small><div><b>{{ hud.ammo }}</b><span>/ {{ hud.reserve }}</span></div><small>R 换弹 · 5 治疗</small></div></div>
        </div>
        <div class="fp-damage" :style="{ opacity: hud.hurt }" aria-hidden="true" />
        <div v-if="touch && hud.phase === 'playing'" class="fp-touch-controls"><div class="fp-stick" @pointerdown="stickStart" @pointermove="stickMove" @pointerup="stickEnd" @pointercancel="stickEnd" @lostpointercapture="stickEnd"><span :style="{ transform: `translate(${stick.x * 31}px, ${stick.y * 31}px)` }" /></div><div class="fp-touch-actions"><button class="fp-fire" @pointerdown.prevent="fireStart" @pointerup="game?.touchFire(false)" @pointercancel="game?.touchFire(false)" @lostpointercapture="game?.touchFire(false)">射击</button><button @click="game?.interact()">搜索 / 撤离</button><button @click="game?.touchAim()">瞄准</button><button @click="game?.reload()">换弹</button><button @click="game?.heal()">治疗</button><button @click="game?.jump()">跳跃</button><button @click="game?.inventory()">背包</button></div></div>
        <div v-if="!touch && hud.phase === 'playing' && !hud.locked" class="fp-unlocked"><span>拖动转向 · J 射击 · 空格跳跃</span><button @click="game?.pause()">暂停 / 恢复鼠标锁定</button></div>

        <div v-if="hud.phase === 'paused'" class="fp-modal"><div class="fp-panel"><p class="fp-eyebrow">行动已暂停 · 进度已保存</p><h2>喘口气，再出发。</h2><p>剩余 {{ timeLabel(hud.seconds) }}，已搜集 ₡ {{ money(hud.value) }} 的物资。</p><button class="fp-primary" @click="game?.resume()">继续行动</button><button @click="game?.menu()">返回整备区</button><button v-if="!confirmAbandon" class="fp-danger" @click="confirmAbandon = true">放弃本次行动</button><div v-else class="fp-confirm"><p>放弃后将损失本次装备和战利品。</p><button class="fp-danger" @click="game?.abandon(); confirmAbandon = false">确认放弃</button><button @click="confirmAbandon = false">继续保留</button></div></div></div>
        <div v-if="hud.phase === 'bag' || hud.phase === 'loot'" class="fp-modal fp-inventory-modal"><div class="fp-inventory"><header class="fp-section-head"><div><h2>{{ hud.phase === 'loot' ? lootName : '随身背包' }}</h2><p>单人行动已暂停 · 物资安全带回后进入仓库</p></div><button @click="game?.resume()">返回行动</button></header><div class="fp-inventory-columns"><section v-if="hud.phase === 'loot'"><h3>容器物资 <small>点击装入背包</small></h3><div class="fp-item-grid"><button v-for="(id, index) in hud.loot" :key="`${id}-${index}`" class="fp-item" :class="`tier-${itemById(id).tier}`" @click="game?.take(index)"><span class="fp-item-symbol">{{ itemById(id).kind === 'tech' ? '▥' : '◇' }}</span><b>{{ itemById(id).name }}</b><span>₡ {{ money(itemById(id).value) }} · {{ itemById(id).slots }} 格</span></button></div><p v-if="!hud.loot.length" class="fp-empty">这个容器已搜索完毕。</p></section><section><h3>背包 {{ bagSlots(hud.bag) }} / {{ BAG_CAPACITY }} <small>₡ {{ money(hud.value) }}</small></h3><div class="fp-bag-capacity"><i v-for="n in BAG_CAPACITY" :key="n" :class="{ filled: n <= bagSlots(hud.bag) }" /></div><div class="fp-item-grid"><div v-for="(id, index) in hud.bag" :key="`${id}-${index}`" class="fp-item" :class="`tier-${itemById(id).tier}`"><b>{{ itemById(id).name }}</b><span>₡ {{ money(itemById(id).value) }} · {{ itemById(id).slots }} 格</span><button @click="game?.drop(index)">丢弃</button></div></div><p v-if="!hud.bag.length" class="fp-empty">背包还是空的，试着搜索附近的物资箱。</p></section></div></div></div>
      </template>

      <div v-if="hud.phase === 'result' && hud.result" class="fp-modal"><div class="fp-panel fp-result" :class="{ success: hud.result.extracted }"><p class="fp-eyebrow">{{ hud.result.extracted ? '行动完成' : '行动终止' }}</p><h2>{{ hud.result.extracted ? '成功撤离' : '撤离失败' }}</h2><p>{{ hud.result.reason }}</p><div class="fp-result-stats"><div><small>带回物资</small><strong>₡ {{ money(hud.result.value) }}</strong></div><div><small>委托奖励</small><strong>₡ {{ money(hud.result.bonus) }}</strong></div><div><small>清除守卫</small><strong>{{ hud.result.kills }}</strong></div></div><p>{{ hud.result.extracted ? '战利品已进入仓库，可出售后购买下一次行动的装备。' : '本次携带物资已损失。整备区可领取免费侦察装备，再次出发。' }}</p><button class="fp-primary" @click="game?.menu(); menuTab = hud.result?.extracted ? 'stash' : 'deploy'">返回整备区</button></div></div>
      <p v-if="hud.notice" class="fp-toast" role="status">{{ hud.notice }}</p>
    </section>
    <template #toolbar><button class="glass-button" @click="toggleSound">{{ soundEnabled ? '音效已开启' : '音效已关闭' }}</button><button class="glass-button" :aria-pressed="touch" @click="toggleTouch">{{ touch ? '触控已开启' : '开启触控' }}</button><button v-if="inRaid" class="glass-button" @click="game?.inventory()">背包</button><button v-if="inRaid" class="glass-button" @click="game?.pause()">暂停</button></template>
  </GameFrame>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import GameFrame from '../../components/GameFrame.vue'
import { PortGame, emptyHud, type Hud } from './engine'
import { BAG_CAPACITY, KITS, SaveStore, bagSlots, bagValue, freshSave, itemById, kitById, parseSave, type KitId } from './model'
import { BUILDINGS, CRATES, EXITS, OBSTACLES } from './map'
import './fog-port.css'

const canvas = ref<HTMLCanvasElement>(), mapCanvas = ref<HTMLCanvasElement>(), importEl = ref<HTMLInputElement>()
const hud = shallowRef<Hud>(emptyHud()), save = shallowRef(freshSave())
const ready = ref(false), fatal = ref(''), touch = ref(false), soundEnabled = ref(true), confirmAbandon = ref(false)
const menuTab = ref('deploy'), selectedKit = ref<KitId>('scout'), stick = ref({ x: 0, y: 0 })
const tabs = [{ id: 'deploy', name: '行动整备' }, { id: 'stash', name: '物资仓库' }, { id: 'guide', name: '行动手册' }]
let game: PortGame | undefined, store: SaveStore | undefined, stickPointer = -1, stickOrigin = { x: 0, y: 0 }
const inRaid = computed(() => !['menu', 'result'].includes(hud.value.phase))
const activeWeapon = computed(() => kitById(hud.value.kit).weapon)
const lootName = computed(() => CRATES.find(c => c.id === hud.value.lootId)?.name ?? '守卫掉落装备')
const locationName = computed(() => BUILDINGS.find(b => Math.abs(hud.value.x - b.x) < b.w / 2 && Math.abs(hud.value.z - b.z) < b.d / 2)?.name ?? (hud.value.z > 25 ? '南岸接驳区' : hud.value.z < -15 ? '北部工业区' : '中央货运场'))
const money = (value: number) => value.toLocaleString('zh-CN')
const timeLabel = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`

function drawMap() {
  const context = mapCanvas.value?.getContext('2d')
  if (!context) return
  context.clearRect(0, 0, 180, 180); context.fillStyle = '#122821e8'; context.fillRect(0, 0, 180, 180)
  context.strokeStyle = '#54726835'; context.lineWidth = 1
  for (let i = 0; i <= 180; i += 30) { context.beginPath(); context.moveTo(i, 0); context.lineTo(i, 180); context.moveTo(0, i); context.lineTo(180, i); context.stroke() }
  const scale = 1.76, pos = (n: number) => 90 + n * scale
  context.fillStyle = '#7d8d7788'
  for (const o of OBSTACLES) context.fillRect(pos(o.x - o.w / 2), pos(o.z - o.d / 2), o.w * scale, o.d * scale)
  for (const crate of CRATES) { context.fillStyle = '#e4bb75'; context.fillRect(pos(crate.x) - 1, pos(crate.z) - 1, 2, 2) }
  for (const exit of EXITS) { context.strokeStyle = '#9fdbb6'; context.strokeRect(pos(exit.x) - 4, pos(exit.z) - 4, 8, 8) }
  context.save(); context.translate(pos(hud.value.x), pos(hud.value.z)); context.rotate(-hud.value.yaw)
  context.fillStyle = '#fff4ce'; context.beginPath(); context.moveTo(0, -6); context.lineTo(-4, 4); context.lineTo(0, 2); context.lineTo(4, 4); context.closePath(); context.fill(); context.restore()
  context.fillStyle = '#c3d9c9'; context.font = '10px sans-serif'; context.fillText('N', 87, 12)
}

function receive(snapshot: Hud) {
  hud.value = snapshot
  if (store) save.value = store.data
  if (snapshot.phase !== 'paused') confirmAbandon.value = false
  void nextTick(drawMap)
}
function initialize() {
  if (!canvas.value) return
  try {
    store ??= new SaveStore(); save.value = store.data
    game = new PortGame(canvas.value, store, receive)
    ready.value = true; fatal.value = ''
  } catch (error) { fatal.value = (error as Error).message }
}
function retry() { game?.destroy(); game = undefined; initialize() }
function toggleSound() { soundEnabled.value = !soundEnabled.value; if (game) game.sound.enabled = soundEnabled.value }
function toggleTouch() { touch.value = !touch.value; stickPointer = -1; stick.value = { x: 0, y: 0 }; game?.touchMove(0, 0); game?.touchFire(false) }
function sell(index: number) {
  if (!store || !save.value.stash[index]) return
  const stash = [...save.value.stash], id = stash.splice(index, 1)[0]!
  try { save.value = store.commit({ ...store.data, stash, credits: store.data.credits + itemById(id).value }); game?.sound.tone('loot') }
  catch (error) { game?.toast((error as Error).message) }
}
function sellAll() {
  if (!store) return
  try { save.value = store.commit({ ...store.data, stash: [], credits: store.data.credits + bagValue(store.data.stash) }); game?.toast('全部物资已出售') }
  catch (error) { game?.toast((error as Error).message) }
}
function exportSave() {
  if (!store) return
  const url = URL.createObjectURL(new Blob([JSON.stringify(store.data)], { type: 'application/json' }))
  const a = document.createElement('a'); a.href = url; a.download = 'fog-port-save.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
async function importSave(event: Event) {
  const input = event.target as HTMLInputElement, file = input.files?.[0]
  if (!file || !store || store.data.active) return
  try {
    if (file.size > 200_000) throw new Error('存档文件过大')
    const parsed = parseSave(await file.text())
    save.value = store.commit(parsed); game?.toast('存档已导入'); menuTab.value = 'deploy'
  } catch (error) { game?.toast(`导入失败，${(error as Error).message}`) }
  input.value = ''
}
function stickStart(event: PointerEvent) {
  if (stickPointer !== -1) return
  stickPointer = event.pointerId
  const target = event.currentTarget as HTMLElement, rect = target.getBoundingClientRect()
  stickOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  target.setPointerCapture(event.pointerId); stickMove(event)
}
function stickMove(event: PointerEvent) {
  if (event.pointerId !== stickPointer) return
  const dx = (event.clientX - stickOrigin.x) / 35, dy = (event.clientY - stickOrigin.y) / 35, length = Math.max(1, Math.hypot(dx, dy))
  stick.value = { x: dx / length, y: dy / length }; game?.touchMove(stick.value.x, stick.value.y)
}
function stickEnd(event: PointerEvent) { if (event.pointerId === stickPointer) { stickPointer = -1; stick.value = { x: 0, y: 0 }; game?.touchMove(0, 0) } }
function fireStart(event: PointerEvent) { (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); game?.touchFire(true) }

onMounted(() => { touch.value = window.matchMedia('(pointer: coarse)').matches; initialize() })
onBeforeUnmount(() => game?.destroy())
</script>
