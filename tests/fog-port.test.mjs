import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import * as THREE from 'three'

function load(relative, imports = {}, globals = {}) {
  const source = readFileSync(new URL(`../src/modules/game/games/fog-port/${relative}.ts`, import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const module = { exports: {} }
  runInNewContext(code, { module, exports: module.exports, require: name => {
    assert.ok(name in imports, name)
    return imports[name]
  }, console, structuredClone, ...globals })
  return module.exports
}

const model = load('model')
const map = load('map', { './model': model })

test('each kit creates a complete valid raid with bounded loot, ammo and persistent equipment', () => {
  for (const kit of model.KITS) {
    const raid = map.createRaid(kit.id, () => 0.5)
    const saved = model.parseSave(JSON.stringify({ ...model.freshSave(), active: raid }))
    assert.equal(saved.active.kit, kit.id)
    assert.equal(saved.active.ammo, kit.magazine)
    assert.equal(Object.keys(raid.crates).length, 12)
    assert.equal(raid.enemies.length, 8)
    assert.ok(raid.enemies.every(enemy => !map.blocked(enemy.x, enemy.z)))
    assert.equal(map.blocked(raid.x, raid.z), false)
  }
})

test('all containers, power controls and exits are reachable from spawn around solid walls', () => {
  const spawn = { x: 0, z: 36 }
  for (const target of [...map.CRATES, map.GENERATOR, ...map.EXITS]) {
    assert.equal(map.blocked(target.x, target.z), false, JSON.stringify(target))
    const route = map.findPath(spawn, target)
    assert.ok(route.length > 0, JSON.stringify(target))
    assert.ok(route.every(point => !map.blocked(point.x, point.z, 0.5)))
  }
  assert.equal(map.lineBlocked({ x: -42, z: 8 }, { x: -28, z: 8 }), true)
  assert.equal(map.lineBlocked({ x: -28, z: 23 }, { x: -28, z: 14 }), false)
  assert.equal(map.blocked(48, 0), true)
})

test('successful extraction settles cargo and contracts once and leaves kit cost spent', () => {
  const raid = map.createRaid('ranger')
  raid.bag = ['chip', 'watch']; raid.kills = 2
  const start = { ...model.freshSave(), credits: 250, active: raid }
  const { save, bonus } = model.settleRaid(start, raid, true)
  assert.equal(bonus, 450)
  assert.equal(save.credits, 700)
  assert.deepEqual([...save.stash], ['chip', 'watch'])
  assert.equal(save.runs, 1); assert.equal(save.extracts, 1)
  assert.equal(save.best, 1770); assert.equal(save.active, null)
  assert.throws(() => model.settleRaid(save, raid, true), /已经结算/)
  assert.equal(model.bagSlots(raid.bag), 2)
})

test('failed raids lose carried cargo while prior stash and funds remain available', () => {
  const raid = map.createRaid('scout'); raid.bag = ['core']; raid.kills = 4
  const start = { ...model.freshSave(), stash: ['wire'], active: raid }
  const { save, bonus } = model.settleRaid(start, raid, false)
  assert.equal(bonus, 0); assert.equal(save.credits, 700)
  assert.deepEqual([...save.stash], ['wire'])
  assert.equal(save.runs, 1); assert.equal(save.extracts, 0); assert.equal(save.best, 0)
})

test('save imports reject corrupt inventories, coordinates, overfull bags and duplicate guards', () => {
  for (const mutate of [
    save => { save.credits = -1 },
    save => { save.stash = ['missing-item'] },
    save => { save.active.x = null },
    save => { save.active.bag = Array(5).fill('core') },
    save => { save.active.searched = ['unknown'] },
    save => { save.active.enemies[1].id = 0 },
    save => { save.active.enemies[1].id = 8 },
    save => { save.active.enemies.pop() },
  ]) {
    const save = { ...model.freshSave(), active: map.createRaid('scout') }
    mutate(save)
    assert.throws(() => model.parseSave(JSON.stringify(save)))
  }
})

test('storage revision prevents a stale second tab from replacing a settled raid', () => {
  const memory = new Map()
  const localStorage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) }
  const { SaveStore } = load('model', {}, { localStorage })
  const first = new SaveStore(), second = new SaveStore()
  first.commit({ ...first.data, credits: 500 })
  assert.throws(() => second.commit({ ...second.data, credits: 999 }), /另一个窗口/)
  assert.equal(JSON.parse(memory.get(model.SAVE_KEY)).credits, 500)
  const restored = new SaveStore()
  restored.commit({ ...restored.data, credits: 550 })
  assert.equal(JSON.parse(memory.get(model.SAVE_KEY)).credits, 550)
})

test('denied browser storage permits a session and exportable progress', () => {
  const { SaveStore } = load('model', {}, { localStorage: { getItem() { throw new Error('denied') } } })
  const store = new SaveStore()
  store.commit({ ...store.data, active: map.createRaid('scout') })
  assert.ok(store.warning)
  assert.equal(model.parseSave(JSON.stringify(store.data)).active.hp, 100)
})

function engineHarness(kit = 'scout') {
  const memory = new Map()
  const storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) }
  const localModel = load('model', {}, { localStorage: storage })
  class Scene {
    scene = new THREE.Scene()
    camera = new THREE.PerspectiveCamera(76, 1, 0.06, 260)
    ray = new THREE.Raycaster()
    walls = []
    targets = []
    guards = new Map()
    loadRaid(raid) {
      this.camera.position.set(raid.x, 1.7, raid.z)
      for (const enemy of raid.enemies) {
        const group = new THREE.Group()
        group.position.set(enemy.x, 0, enemy.z)
        const head = new THREE.Mesh(new THREE.BoxGeometry(.36, .36, .34), new THREE.MeshBasicMaterial())
        head.position.y = 1.62; head.userData = { enemyId: enemy.id, head: true }
        group.add(head); this.scene.add(group); this.guards.set(enemy.id, group); this.targets.push(head)
      }
      this.scene.add(this.camera)
    }
    trace() {}
    updateRaid() {}
    render() {}
    preview() {}
    dispose() {}
  }
  const doc = Object.assign(new EventTarget(), { pointerLockElement: null })
  const win = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) })
  const canvas = Object.assign(new EventTarget(), { focus() {} })
  const { PortGame } = load('engine', { three: THREE, './scene': { PortScene: Scene }, './model': localModel, './map': map }, {
    window: win, document: doc, AbortController, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    HTMLInputElement: class {}, HTMLSelectElement: class {},
  })
  const store = new localModel.SaveStore()
  let hud
  const game = new PortGame(canvas, store, value => { hud = value })
  game.start(kit)
  return { game, store, get hud() { return hud } }
}

test('raycast combat respects cover, head damage, ammunition and a single kill reward', () => {
  const { game } = engineHarness()
  const enemy = game.raid.enemies[0]
  enemy.x = 0; enemy.z = 30
  game.world.guards.get(0).position.set(0, 0, 30)
  const wall = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 1), new THREE.MeshBasicMaterial())
  wall.position.set(0, 1.5, 33); game.world.scene.add(wall); game.world.walls.push(wall)
  game.shoot()
  assert.equal(enemy.hp, 85); assert.equal(game.raid.ammo, 11)
  game.world.scene.remove(wall); game.world.walls.length = 0; game.cooldown = 0
  game.shoot()
  assert.ok(Math.abs(enemy.hp - 23.8) < 0.001)
  game.cooldown = 0; game.shoot()
  assert.equal(enemy.hp, 0); assert.equal(game.raid.kills, 1); assert.equal(game.raid.reserve, 78)
  assert.deepEqual([...game.raid.crates['guard-0']], ['radio', 'wire'])
  game.cooldown = 0; game.shoot()
  assert.equal(game.raid.kills, 1); assert.equal(game.raid.reserve, 78)
  game.destroy()
})

test('Space jumps without firing, lands once, cannot double jump, and respects pause', () => {
  const { game } = engineHarness('ranger')
  game.updateGuards = () => {}
  const key = (code, repeat = false) => game.keydown({ code, repeat, target: null, preventDefault() {} })
  key('Space')
  game.tick(.15)
  assert.ok(game.jumpHeight > 0)
  assert.equal(game.raid.ammo, 24)
  const risingVelocity = game.jumpVelocity
  key('Space'); key('Space', true)
  assert.equal(game.jumpVelocity, risingVelocity)
  game.pause(); const height = game.jumpHeight
  game.frame(1000); game.frame(2000)
  assert.equal(game.jumpHeight, height)
  game.resume()
  for (let i = 0; i < 12; i++) game.tick(.05)
  assert.equal(game.jumpHeight, 0); assert.equal(game.jumpVelocity, 0)
  assert.equal(game.raid.ammo, 24)
  key('Space'); game.tick(.1)
  assert.ok(game.jumpHeight > 0)
  key('KeyJ'); game.tick(.2)
  assert.ok(game.raid.ammo < 23)
  game.destroy()
})

test('5 heals and F searches while the retired H and E bindings do nothing', () => {
  const { game } = engineHarness()
  game.updateGuards = () => {}
  const key = code => game.keydown({ code, repeat: false, target: null, preventDefault() {} })
  game.raid.hp = 40
  key('KeyH'); assert.equal(game.healing, 0)
  key('Digit5')
  for (let i = 0; i < 25; i++) game.tick(.1)
  assert.equal(game.raid.hp, 95); assert.equal(game.raid.meds, 1)
  key('Numpad5')
  for (let i = 0; i < 25; i++) game.tick(.1)
  assert.equal(game.raid.hp, 100); assert.equal(game.raid.meds, 0)
  game.raid.x = -3; game.raid.z = 30
  key('KeyE'); assert.equal(game.action, null)
  key('KeyF'); assert.equal(game.action.id, 'shore')
  for (let i = 0; i < 17; i++) game.tick(.1)
  assert.equal(game.phase, 'loot')
  game.destroy()
})

test('all extraction conditions gate entry and moving away cancels the countdown', () => {
  const { game, store } = engineHarness()
  const raid = game.raid
  raid.x = 0; raid.z = 43; game.interact()
  assert.equal(game.action, null)
  raid.time = 550; game.interact()
  assert.equal(game.action.type, 'exit')
  raid.z = 36; game.tick(.1)
  assert.equal(game.action, null)
  raid.x = 43; raid.z = 1; game.interact()
  assert.equal(game.action, null)
  raid.power = true; game.interact()
  assert.equal(game.action.id, 'power')
  game.pause(); game.resume()
  raid.x = -40; raid.z = -40; raid.bag = ['core', 'core', 'wire']; game.interact()
  assert.equal(game.action, null)
  raid.bag = ['core', 'core']; game.interact()
  assert.equal(game.action.id, 'north')
  game.updateGuards = () => {}
  for (let i = 0; i < 51; i++) game.tick(.1)
  assert.equal(game.phase, 'result'); assert.equal(store.data.extracts, 1)
  assert.deepEqual([...store.data.stash], ['core', 'core'])
  game.destroy()
})

test('inventory capacity preserves untaken loot and timed reload and healing consume supplies', () => {
  const { game } = engineHarness()
  const raid = game.raid
  game.openLoot('shore'); raid.bag = ['core', 'core', 'core', 'core']; raid.crates.shore = ['chip']
  game.take(0)
  assert.equal(raid.crates.shore.length, 1); assert.equal(raid.bag.length, 4)
  game.drop(0); game.take(0)
  assert.equal(raid.crates.shore.length, 0); assert.equal(raid.bag[3], 'chip')
  game.resume(); game.updateGuards = () => {}
  raid.ammo = 2; raid.reserve = 4; game.reload()
  for (let i = 0; i < 18; i++) game.tick(.1)
  assert.equal(raid.ammo, 6); assert.equal(raid.reserve, 0)
  raid.hp = 60; game.heal()
  for (let i = 0; i < 25; i++) game.tick(.1)
  assert.equal(raid.hp, 100); assert.equal(raid.meds, 1)
  game.pause(); const before = raid.time
  game.frame(1000); game.frame(2000)
  assert.equal(raid.time, before)
  game.destroy()
})
