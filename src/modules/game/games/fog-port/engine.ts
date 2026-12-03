import * as THREE from 'three'
import { PortScene } from './scene'
import { BAG_CAPACITY, RAID_SECONDS, SaveStore, bagSlots, bagValue, itemById, kitById, settleRaid, type KitId, type Raid } from './model'
import { CRATES, EXITS, GENERATOR, PATROLS, blocked, distance, findPath, lineBlocked, createRaid } from './map'

export type Phase = 'menu' | 'playing' | 'paused' | 'bag' | 'loot' | 'result'
export interface Result { extracted: boolean; reason: string; value: number; bonus: number; kills: number; items: string[] }
export interface Hud {
  phase: Phase; kit: KitId; hp: number; armor: number; ammo: number; reserve: number; meds: number; stamina: number; seconds: number
  bag: string[]; value: number; x: number; z: number; yaw: number; power: boolean; kills: number
  prompt: string; notice: string; progress: number; action: string; hit: number; hurt: number; aiming: boolean
  lootId: string; loot: string[]; result: Result | null; locked: boolean
}
export const emptyHud = (): Hud => ({ phase: 'menu', kit: 'scout', hp: 100, armor: 0, ammo: 0, reserve: 0, meds: 2, stamina: 100, seconds: RAID_SECONDS,
  bag: [], value: 0, x: 0, z: 36, yaw: 0, power: false, kills: 0, prompt: '', notice: '', progress: 0, action: '', hit: 0, hurt: 0,
  aiming: false, lootId: '', loot: [], result: null, locked: false })

class Sounds {
  private context?: AudioContext
  enabled = true
  unlock() {
    try { this.context ??= new AudioContext(); void this.context.resume().catch(() => {}) } catch { /* Audio is optional. */ }
  }
  tone(kind: 'shot' | 'hit' | 'loot' | 'hurt' | 'step' | 'done') {
    if (!this.enabled || !this.context || this.context.state !== 'running') return
    const context = this.context, oscillator = context.createOscillator(), gain = context.createGain()
    const frequency = { shot: 110, hit: 650, loot: 800, hurt: 70, step: 60, done: 1080 }[kind]
    oscillator.type = kind === 'loot' || kind === 'done' ? 'sine' : 'triangle'
    oscillator.frequency.setValueAtTime(frequency, context.currentTime)
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(25, frequency / 3), context.currentTime + 0.12)
    gain.gain.setValueAtTime(kind === 'step' ? 0.02 : 0.075, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.16)
    oscillator.connect(gain).connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + 0.17)
  }
  dispose() { void this.context?.close().catch(() => {}) }
}

export class PortGame {
  readonly world: PortScene
  readonly sound = new Sounds()
  phase: Phase = 'menu'
  raid: Raid | null = null
  private keys = new Set<string>()
  private controller = new AbortController()
  private frameId = 0
  private previous = 0
  private elapsed = 0
  private syncTime = 0
  private saveTime = 0
  private cooldown = 0
  private reloadTime = 0
  private healing = 0
  private recoil = 0
  private hit = 0
  private hurt = 0
  private bob = 0
  private jumpHeight = 0
  private jumpVelocity = 0
  private notice = ''
  private noticeTime = 0
  private firing = false
  private aiming = false
  private move = { x: 0, y: 0 }
  private lookPointer: { id: number; x: number; y: number } | null = null
  private action: { type: 'crate' | 'power' | 'exit'; id: string; x: number; z: number; time: number; duration: number; label: string } | null = null
  private lootId = ''
  private result: Result | null = null
  private ai = new Map<number, { path: { x: number; z: number }[]; pathTime: number; shot: number }>()
  private lastStep = 0

  constructor(readonly canvas: HTMLCanvasElement, readonly store: SaveStore, private update: (hud: Hud) => void) {
    this.world = new PortScene(canvas)
    const signal = this.controller.signal
    window.addEventListener('keydown', this.keydown, { signal })
    window.addEventListener('keyup', event => this.keys.delete(event.code), { signal })
    window.addEventListener('blur', () => this.pause(), { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause() }, { signal })
    window.addEventListener('pagehide', () => this.checkpoint(), { signal })
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement !== canvas && this.phase === 'playing' && !this.lookPointer) this.pause()
      this.publish()
    }, { signal })
    document.addEventListener('pointerlockerror', () => this.toast('可拖动画面转向，J 射击；空格跳跃，F 交互。'), { signal })
    document.addEventListener('mousemove', event => {
      if (document.pointerLockElement === canvas && this.phase === 'playing') this.look(event.movementX, event.movementY)
    }, { signal })
    canvas.addEventListener('pointerdown', this.pointerDown, { signal })
    canvas.addEventListener('pointermove', this.pointerMove, { signal })
    canvas.addEventListener('pointerup', this.pointerUp, { signal })
    canvas.addEventListener('pointercancel', this.pointerUp, { signal })
    window.addEventListener('pointerup', event => { if (event.pointerType === 'mouse') { this.firing = false; this.aiming = false } }, { signal })
    canvas.addEventListener('contextmenu', event => event.preventDefault(), { signal })
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); this.pause(); this.toast('图形设备连接中断，进度已保存。请重新载入页面继续。', 30) }, { signal })
    window.addEventListener('storage', event => { if (event.key === 'yumo.fog-port.v1') { this.pause(); this.toast('另一个窗口更新了存档，请重新载入后继续。', 60) } }, { signal })
    this.frameId = requestAnimationFrame(this.frame)
    this.publish()
  }

  start(kit: KitId) {
    if (this.phase !== 'menu' || this.store.data.active) return
    if (this.store.data.stash.length > 480) { this.toast('请先出售仓库物资，为新战利品留出空间。'); return }
    const loadout = kitById(kit)
    if (this.store.data.credits < loadout.cost) { this.toast('资金不足，请选择免费侦察装备。'); return }
    const raid = createRaid(kit)
    try { this.store.commit({ ...this.store.data, credits: this.store.data.credits - loadout.cost, active: raid }) }
    catch (error) { this.toast(String((error as Error).message)); return }
    this.load(raid)
  }

  continueRaid() {
    if (this.phase !== 'menu' || !this.store.data.active) return
    this.load(structuredClone(this.store.data.active))
  }

  private load(raid: Raid) {
    if (blocked(raid.x, raid.z)) { raid.x = 0; raid.z = 36 }
    this.raid = structuredClone(raid)
    this.phase = 'playing'; this.result = null; this.lootId = ''; this.action = null
    this.cooldown = this.reloadTime = this.healing = this.recoil = this.hurt = this.hit = 0
    this.jumpHeight = this.jumpVelocity = 0
    this.ai.clear(); this.clearInput()
    this.world.loadRaid(this.raid)
    this.sound.unlock(); this.lock()
    this.toast(raid.time > RAID_SECONDS - 45 ? '搜索岸边补给箱。南岸接驳点在开局 45 秒后开放。' : '行动已恢复。南岸接驳点已开放，可前往撤离。', 7)
    this.publish()
  }

  private lock() {
    this.canvas.focus({ preventScroll: true })
    if (window.matchMedia('(pointer: coarse)').matches) return
    try {
      const result = this.canvas.requestPointerLock?.()
      if (result) void result.catch(() => this.toast('可拖动画面转向，J 射击，空格跳跃。'))
    } catch { this.toast('可拖动画面转向，J 射击，空格跳跃。') }
  }

  private release() { if (document.pointerLockElement === this.canvas) document.exitPointerLock() }
  private clearInput() { this.keys.clear(); this.firing = this.aiming = false; this.move = { x: 0, y: 0 }; this.lookPointer = null }
  pause() {
    if (this.phase !== 'playing') return
    this.phase = 'paused'; this.action = null; this.clearInput(); this.release(); this.checkpoint(); this.publish()
  }
  resume() {
    if (!['paused', 'bag', 'loot'].includes(this.phase)) return
    this.phase = 'playing'; this.clearInput(); this.sound.unlock(); this.lock(); this.publish()
  }
  inventory() {
    if (this.phase === 'playing') { this.phase = 'bag'; this.action = null; this.clearInput(); this.release(); this.checkpoint(); this.publish() }
    else if (this.phase === 'bag') this.resume()
  }
  menu() {
    if (this.phase === 'playing') this.pause()
    this.checkpoint(); this.phase = 'menu'; this.clearInput(); this.release(); this.publish()
  }
  abandon() { if (this.raid && this.phase !== 'result') this.finish(false, '主动结束行动') }
  touchMove(x: number, y: number) { this.move = { x, y } }
  touchFire(active: boolean) { this.firing = active; if (active) { this.sound.unlock(); this.shoot() } }
  touchAim() { this.aiming = !this.aiming }
  jump() {
    if (!this.raid || this.phase !== 'playing' || this.jumpHeight > 0 || this.jumpVelocity > 0) return
    this.jumpVelocity = 6
    this.action = null; this.healing = 0
  }
  look(dx: number, dy: number) {
    if (!this.raid || this.phase !== 'playing') return
    const sensitivity = this.aiming ? 0.0015 : 0.0028
    this.raid.yaw -= dx * sensitivity
    this.raid.pitch = THREE.MathUtils.clamp(this.raid.pitch - dy * sensitivity, -1.25, 1.25)
  }

  private keydown = (event: KeyboardEvent) => {
    if (this.phase === 'menu' || this.phase === 'result' || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return
    const code = event.code
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) event.preventDefault()
    this.keys.add(code)
    if (event.repeat) return
    if (code === 'Escape' || code === 'KeyP') { if (this.phase === 'playing') this.pause(); else this.resume() }
    if (code === 'Tab' || code === 'KeyB') this.inventory()
    if (code === 'KeyR') this.reload()
    if (code === 'Digit5' || code === 'Numpad5') this.heal()
    if (code === 'KeyF') this.interact()
    if (code === 'Space') this.jump()
    if (code === 'KeyJ') this.shoot()
  }
  private pointerDown = (event: PointerEvent) => {
    if (this.phase !== 'playing') return
    this.sound.unlock()
    if (document.pointerLockElement === this.canvas) {
      if (event.button === 0) { this.firing = true; this.shoot() }
      if (event.button === 2) this.aiming = true
    } else {
      this.lookPointer = { id: event.pointerId, x: event.clientX, y: event.clientY }
      this.canvas.setPointerCapture(event.pointerId)
    }
  }
  private pointerMove = (event: PointerEvent) => {
    if (this.lookPointer?.id !== event.pointerId) return
    this.look(event.clientX - this.lookPointer.x, event.clientY - this.lookPointer.y)
    this.lookPointer.x = event.clientX; this.lookPointer.y = event.clientY
  }
  private pointerUp = (event: PointerEvent) => {
    if (this.lookPointer?.id === event.pointerId) this.lookPointer = null
    if (event.pointerType === 'mouse') { this.firing = false; this.aiming = false }
  }

  reload() {
    const r = this.raid
    if (!r || this.phase !== 'playing' || this.reloadTime > 0 || this.healing > 0 || !r.reserve || r.ammo === kitById(r.kit).magazine) return
    this.reloadTime = 1.7; this.action = null; this.sound.tone('loot')
  }
  heal() {
    const r = this.raid
    if (!r || this.phase !== 'playing' || this.healing > 0 || this.reloadTime > 0 || r.hp >= 100 || !r.meds) return
    this.healing = 2.4; this.action = null
  }
  shoot() {
    const r = this.raid
    if (!r || this.phase !== 'playing' || this.cooldown > 0 || this.reloadTime > 0 || this.healing > 0) return
    if (r.ammo <= 0) { this.reload(); return }
    const kit = kitById(r.kit)
    r.ammo--; this.cooldown = kit.interval; this.recoil = kit.recoil; this.action = null
    this.world.scene.updateMatrixWorld(true)
    this.world.ray.setFromCamera(new THREE.Vector2(0, 0), this.world.camera)
    const targets = this.world.targets.filter(target => this.world.guards.get(target.userData.enemyId)?.visible)
    const hit = this.world.ray.intersectObjects([...this.world.walls, ...targets], false)[0]
    const from = this.world.camera.position.clone()
    const endpoint = hit?.point ?? from.clone().add(this.world.ray.ray.direction.clone().multiplyScalar(70))
    this.world.trace(from.clone().add(new THREE.Vector3(0, -0.12, 0)), endpoint)
    if (hit && hit.object.userData.enemyId !== undefined) {
      const enemy = r.enemies.find(e => e.id === hit.object.userData.enemyId)!
      enemy.hp = Math.max(0, enemy.hp - kit.damage * (hit.object.userData.head ? 1.8 : 1))
      enemy.alert = 12; this.hit = 0.22; this.sound.tone('hit')
      if (enemy.hp === 0) {
        r.kills++; this.world.guards.get(enemy.id)!.visible = false
        r.reserve = Math.min(1000, r.reserve + 18)
        const id = `guard-${enemy.id}`; r.crates[id] = [enemy.id === 5 ? 'core' : 'radio', 'wire']
        this.toast('目标已清除 · 补充 18 发弹药，可搜索掉落装备。')
        this.checkpoint()
      }
    }
    for (const enemy of r.enemies) if (enemy.hp > 0 && distance(r, enemy) < 27) enemy.alert = 12
    this.sound.tone('shot')
    r.pitch = THREE.MathUtils.clamp(r.pitch + kit.recoil * 0.25, -1.25, 1.25)
  }

  private target() {
    const r = this.raid
    if (!r) return null
    for (const exit of EXITS) if (distance(r, exit) < 2.7) return { type: 'exit' as const, ...exit }
    if (!r.power && distance(r, GENERATOR) < 2.7 && !lineBlocked(r, GENERATOR)) return { type: 'power' as const, id: 'generator', ...GENERATOR, name: '启动发电机' }
    const crates = [...CRATES, ...r.enemies.filter(e => e.hp <= 0).map(e => ({ ...e, name: '守卫掉落装备', id: `guard-${e.id}`, tier: 0 }))]
    const nearby = crates.filter(c => distance(r, c) < 2.7 && !lineBlocked(r, c) && r.crates[c.id]?.length).sort((a, b) => distance(r, a) - distance(r, b))[0]
    return nearby ? { type: 'crate' as const, ...nearby } : null
  }

  private exitProblem(id: string) {
    const r = this.raid!
    if (id === 'shore' && r.time > RAID_SECONDS - 45) return `接驳船将在 ${Math.ceil(r.time - RAID_SECONDS + 45)} 秒后到达`
    if (id === 'power' && !r.power) return '需要先启动供电车间的发电机'
    if (id === 'north' && bagSlots(r.bag) > 6) return '检修通道仅允许携带 6 格物资'
    return ''
  }
  interact() {
    if (this.phase !== 'playing' || this.action || this.reloadTime || this.healing || this.jumpHeight > 0 || this.jumpVelocity > 0) return
    const target = this.target()
    if (!target) return
    if (target.type === 'exit') {
      const problem = this.exitProblem(target.id)
      if (problem) { this.toast(problem); return }
    }
    if (target.type === 'crate' && this.raid!.searched.includes(target.id)) { this.openLoot(target.id); return }
    const duration = target.type === 'crate' ? 1.6 : target.type === 'power' ? 3 : EXITS.find(e => e.id === target.id)!.seconds
    this.action = { type: target.type, id: target.id, x: target.x, z: target.z, duration, time: 0,
      label: target.type === 'crate' ? '正在搜索' : target.type === 'power' ? '正在恢复供电' : '正在撤离 · 留在信号区' }
  }
  private openLoot(id: string) {
    this.lootId = id; this.phase = 'loot'; this.action = null; this.clearInput(); this.release(); this.checkpoint(); this.publish()
  }
  take(index: number) {
    const r = this.raid, items = r?.crates[this.lootId]
    if (this.phase !== 'loot' || !r || !items?.[index]) return
    const id = items[index]!
    if (bagSlots(r.bag) + itemById(id).slots > BAG_CAPACITY) { this.toast('背包已满，请先丢弃低价值物资。'); return }
    r.bag.push(id); items.splice(index, 1); this.sound.tone('loot'); this.checkpoint(); this.publish()
  }
  drop(index: number) {
    if (!this.raid || !['bag', 'loot'].includes(this.phase)) return
    this.raid.bag.splice(index, 1); this.checkpoint(); this.publish()
  }

  private updateGuards(dt: number, running: boolean) {
    const r = this.raid!
    for (const enemy of r.enemies) {
      if (enemy.hp <= 0) continue
      let state = this.ai.get(enemy.id)
      if (!state) { state = { path: [], pathTime: 0, shot: 1.6 }; this.ai.set(enemy.id, state) }
      const range = distance(r, enemy)
      const visible = range < 23 && !lineBlocked(enemy, r)
      const front = Math.cos(enemy.yaw) * (r.z - enemy.z) + Math.sin(enemy.yaw) * (r.x - enemy.x) > range * 0.15
      if (visible && (front || range < 7 || running && range < 16 || enemy.alert > 0)) enemy.alert = 10
      else enemy.alert = Math.max(0, enemy.alert - dt)
      state.shot -= dt; state.pathTime -= dt
      if (enemy.alert > 0 && visible) {
        enemy.yaw = Math.atan2(r.x - enemy.x, r.z - enemy.z)
        if (state.shot <= 0) {
          state.shot = 1.1 + Math.random() * 0.7
          this.world.trace(new THREE.Vector3(enemy.x, 1.3, enemy.z), new THREE.Vector3(r.x, 1.4 + this.jumpHeight, r.z), true)
          if (Math.random() < (running ? 0.32 : 0.6) * (range < 16 ? 1 : 0.65)) {
            const damage = enemy.id === 5 ? 15 : 10
            const absorbed = Math.min(r.armor, damage * 0.7)
            r.armor -= absorbed; r.hp = Math.max(0, r.hp - damage + absorbed)
            this.hurt = 0.55; this.sound.tone('hurt'); this.healing = 0
          }
        }
        if (range < 12) continue
      } else state.shot = Math.max(state.shot, 0.7)
      const route = PATROLS[enemy.id]!
      const goal = enemy.alert > 0 ? r : route[enemy.patrol % route.length]!
      if (distance(enemy, goal) < 1.5 && enemy.alert <= 0) { enemy.patrol = (enemy.patrol + 1) % route.length; state.pathTime = 0 }
      if (state.pathTime <= 0) { state.path = lineBlocked(enemy, goal) ? findPath(enemy, goal) : [{ x: goal.x, z: goal.z }]; state.pathTime = 1.8 }
      const next = state.path[0]
      if (!next) continue
      const length = distance(enemy, next)
      if (length < 0.5) { state.path.shift(); continue }
      const speed = Math.min(length, dt * (enemy.alert > 0 ? 2.6 : 1.4))
      const dx = (next.x - enemy.x) / length, dz = (next.z - enemy.z) / length
      if (!blocked(enemy.x + dx * speed, enemy.z, 0.4)) enemy.x += dx * speed
      if (!blocked(enemy.x, enemy.z + dz * speed, 0.4)) enemy.z += dz * speed
      if (!visible || enemy.alert <= 0) enemy.yaw = Math.atan2(dx, dz)
    }
  }

  private tick(dt: number) {
    const r = this.raid!
    if (r.hp <= 0 || r.time <= 0) { this.finish(false, r.hp <= 0 ? '行动中失去战斗能力' : '错过最后撤离时间'); return }
    r.time = Math.max(0, r.time - dt)
    if (this.jumpHeight > 0 || this.jumpVelocity > 0) {
      // A 0.9 m jump stays below the lowest 1.1 m obstacle; horizontal collision remains solid.
      this.jumpHeight = Math.max(0, this.jumpHeight + this.jumpVelocity * dt - 10 * dt * dt)
      this.jumpVelocity -= 20 * dt
      if (this.jumpHeight === 0) { this.jumpVelocity = 0; this.sound.tone('step') }
    }
    this.cooldown = Math.max(0, this.cooldown - dt)
    if (this.reloadTime > 0) {
      this.reloadTime = Math.max(0, this.reloadTime - dt)
      if (!this.reloadTime) { const count = Math.min(r.reserve, kitById(r.kit).magazine - r.ammo); r.ammo += count; r.reserve -= count }
    }
    if (this.healing > 0) {
      this.healing = Math.max(0, this.healing - dt)
      if (!this.healing) { r.meds--; r.hp = Math.min(100, r.hp + 55); this.sound.tone('done'); this.checkpoint() }
    }
    const turn = Number(this.keys.has('ArrowLeft')) - Number(this.keys.has('ArrowRight'))
    r.yaw += turn * dt * 1.8
    const forward = Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')) - Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')) - this.move.y
    const side = Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA')) + this.move.x
    const moving = Math.hypot(forward, side) > 0.1
    const running = moving && this.keys.has('ShiftLeft') && r.stamina > 1 && !this.aiming
    r.stamina = THREE.MathUtils.clamp(r.stamina + dt * (running ? -22 : 14), 0, 100)
    if (moving) {
      const length = Math.max(1, Math.hypot(forward, side)), speed = dt * (running ? 7.4 : this.aiming ? 2.5 : 4.3)
      const dx = (-Math.sin(r.yaw) * forward + Math.cos(r.yaw) * side) / length * speed
      const dz = (-Math.cos(r.yaw) * forward - Math.sin(r.yaw) * side) / length * speed
      if (!blocked(r.x + dx, r.z)) r.x += dx
      if (!blocked(r.x, r.z + dz)) r.z += dz
      this.bob += dt * (running ? 11 : 7)
      if (this.elapsed - this.lastStep > (running ? 0.28 : 0.44)) { this.sound.tone('step'); this.lastStep = this.elapsed }
    }
    if ((this.firing || this.keys.has('KeyJ')) && kitById(r.kit).automatic) this.shoot()
    this.updateGuards(dt, running)
    if (r.hp <= 0) { this.finish(false, '行动中失去战斗能力'); return }
    if (this.action) {
      if (distance(r, this.action) > 2.9) { this.action = null; this.toast('已离开交互范围') }
      else {
        this.action.time += dt
        if (this.action.time >= this.action.duration) {
          const action = this.action; this.action = null
          if (action.type === 'crate') { r.searched.push(action.id); this.openLoot(action.id) }
          if (action.type === 'power') { r.power = true; this.sound.tone('done'); this.toast('供电已恢复，东侧货运闸可撤离。'); this.checkpoint() }
          if (action.type === 'exit') { this.finish(true, EXITS.find(e => e.id === action.id)!.name); return }
        }
      }
    }
    this.saveTime += dt
    if (this.saveTime > 5) { this.saveTime = 0; this.checkpoint() }
  }

  private finish(extracted: boolean, reason: string) {
    const r = this.raid
    if (!r || this.phase === 'result') return
    try {
      const settlement = settleRaid(this.store.data, r, extracted)
      this.store.commit(settlement.save)
      this.result = { extracted, reason, value: extracted ? bagValue(r.bag) : 0, bonus: settlement.bonus, kills: r.kills, items: extracted ? [...r.bag] : [] }
      this.phase = 'result'; this.clearInput(); this.release(); this.action = null
      this.sound.tone(extracted ? 'done' : 'hurt'); this.publish()
    } catch (error) { this.phase = 'paused'; this.clearInput(); this.release(); this.toast((error as Error).message, 30) }
  }

  checkpoint() {
    if (!this.raid || this.phase === 'menu' || this.phase === 'result') return
    try { this.store.commit({ ...this.store.data, active: structuredClone(this.raid) }) }
    catch (error) {
      this.phase = 'paused'; this.clearInput(); this.release(); this.toast((error as Error).message, 30)
    }
  }
  toast(message: string, seconds = 4) { this.notice = message; this.noticeTime = seconds; this.publish() }

  private publish() {
    const r = this.raid, target = this.phase === 'playing' ? this.target() : null
    let prompt = target ? `${target.type === 'crate' ? '搜索' : target.type === 'exit' ? '撤离' : ''}${target.name}` : ''
    if (target?.type === 'exit') prompt = this.exitProblem(target.id) || prompt
    this.update({ ...emptyHud(), phase: this.phase,
      ...(r ? { kit: r.kit, hp: Math.ceil(r.hp), armor: Math.ceil(r.armor), ammo: r.ammo, reserve: r.reserve, meds: r.meds, stamina: r.stamina, seconds: Math.ceil(r.time),
        bag: [...r.bag], value: bagValue(r.bag), x: r.x, z: r.z, yaw: r.yaw, power: r.power, kills: r.kills } : {}),
      prompt, notice: this.notice, progress: this.action ? this.action.time / this.action.duration : this.reloadTime ? 1 - this.reloadTime / 1.7 : this.healing ? 1 - this.healing / 2.4 : 0,
      action: this.action?.label ?? (this.reloadTime ? '更换弹匣' : this.healing ? '使用医疗包' : ''),
      hit: this.hit, hurt: this.hurt, aiming: this.aiming, lootId: this.lootId, loot: [...(r?.crates[this.lootId] ?? [])], result: this.result,
      locked: document.pointerLockElement === this.canvas,
    })
  }
  private frame = (now: number) => {
    const dt = Math.min((now - (this.previous || now)) / 1000, 0.04)
    this.previous = now; this.elapsed += dt
    if (this.phase === 'playing' && this.raid) this.tick(dt)
    this.recoil *= Math.exp(-dt * 18); this.hit = Math.max(0, this.hit - dt); this.hurt = Math.max(0, this.hurt - dt)
    this.noticeTime -= dt
    if (this.noticeTime <= 0) this.notice = ''
    if (this.phase === 'menu' || this.phase === 'result') this.world.preview(this.elapsed)
    else if (this.raid) this.world.updateRaid(this.raid, this.bob, this.aiming, this.recoil, this.reloadTime, this.jumpHeight)
    this.world.render(dt, this.elapsed)
    this.syncTime += dt
    if (this.syncTime > 0.08) { this.syncTime = 0; this.publish() }
    this.frameId = requestAnimationFrame(this.frame)
  }
  destroy() { this.checkpoint(); cancelAnimationFrame(this.frameId); this.controller.abort(); this.release(); this.sound.dispose(); this.world.dispose() }
}
