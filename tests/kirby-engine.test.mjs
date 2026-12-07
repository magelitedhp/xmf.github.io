import test from 'node:test'
import assert from 'node:assert/strict'
import { loadEngine } from '../scripts/kirby/load-typescript.mjs'

const { InputState } = loadEngine('engine/input')
const { FixedClock } = loadEngine('engine/clock')
const { GameSession } = loadEngine('engine/session')
const { SaveStore } = loadEngine('engine/storage')
const plain = value => JSON.parse(JSON.stringify(value))

test('keyboard aliases and multiple pointers do not cancel each other', () => {
  const input = new InputState()
  input.press('key:ArrowRight', 'right')
  input.press('pointer:1', 'right')
  input.press('pointer:2', 'a')
  input.press('pointer:3', 'b')
  assert.deepEqual([...input.sample().held].sort(), ['a', 'b', 'right'])
  input.release('pointer:1')
  assert.equal(input.sample().held.has('right'), true)
  input.release('key:ArrowRight')
  assert.equal(input.sample().released.has('right'), true)
  assert.equal(input.sample().held.has('a'), true)
})

test('short taps survive between ticks, auto-repeat does not retrigger, blur clears edges', () => {
  const input = new InputState()
  input.press('key:KeyZ', 'a')
  input.release('key:KeyZ')
  let frame = input.sample()
  assert.equal(frame.pressed.has('a'), true)
  assert.equal(frame.released.has('a'), true)
  assert.equal(frame.held.has('a'), false)
  input.press('key:KeyX', 'b')
  input.sample()
  input.press('key:KeyX', 'b')
  assert.equal(input.sample().pressed.size, 0)
  input.clear()
  frame = input.sample()
  assert.equal(frame.held.size + frame.pressed.size + frame.released.size, 0)
})

test('10 seconds produce identical logic frames at 60, 120 and 144 Hz', () => {
  // This fixture exercises a non-integer tick rate; it is not an original-game measurement.
  const ticks = 59.7275
  for (const refresh of [60, 120, 144]) {
    const clock = new FixedClock(ticks)
    const frames = []
    clock.resume()
    for (let i = 0; i <= refresh * 10; i++) clock.advance(i * 1000 / refresh, f => frames.push(f))
    assert.equal(frames.length, Math.floor(ticks * 10))
    assert.equal(frames.at(-1), frames.length - 1)
  }
})

test('background gaps pause without fast-forward; stale timestamps do not add time', () => {
  const clock = new FixedClock(60)
  clock.resume()
  clock.advance(0, () => {})
  clock.advance(20, () => {})
  assert.equal(clock.advance(10, () => {}).steps, 0)
  assert.equal(clock.advance(40, () => {}).frame, 2)
  assert.equal(clock.advance(20_000, () => {}).suspended, true)
  assert.equal(clock.frame, 2)
  clock.resume()
  clock.advance(50_000, () => {})
  clock.advance(50_020, () => {})
  assert.equal(clock.frame, 3)
})

test('tick exceptions suspend the clock and never silently restart it', () => {
  const clock = new FixedClock(60)
  clock.resume()
  clock.advance(0, () => {})
  assert.throws(() => clock.advance(20, () => { throw Error('fault') }), /fault/)
  assert.equal(clock.isPaused, true)
  assert.equal(clock.frame, 0)
})

function scheduler() {
  let next = 0
  const callbacks = new Map()
  return {
    callbacks,
    request(callback) { callbacks.set(++next, callback); return next },
    cancel(id) { callbacks.delete(id) },
    pump(time) {
      const batch = [...callbacks.values()]
      callbacks.clear()
      for (const callback of batch) callback(time)
    },
  }
}

// Fake worlds validate host lifecycle only, never game content or original-game completion.
function world(outcome = 'continue') {
  return {
    ticks: 0, renders: 0, disposed: 0, paused: false,
    tick() { this.ticks++; return outcome },
    render() { this.renders++ },
    setPaused(value) { this.paused = value },
    snapshot() { return { ticks: this.ticks } },
    dispose() { this.disposed++ },
  }
}

test('host lifecycle supports play, pause, resume, final screen and return without duplicate loops', async () => {
  const frames = scheduler()
  const game = world('ending')
  const session = new GameSession(60, frames)
  assert.equal(await session.start(async () => game), true)
  assert.equal(frames.callbacks.size, 1)
  session.pause()
  assert.equal(frames.callbacks.size, 0)
  session.resume()
  session.resume()
  assert.equal(frames.callbacks.size, 1)
  frames.pump(0)
  frames.pump(20)
  assert.equal(session.phase, 'ending')
  assert.equal(game.ticks, 1)
  assert.equal(frames.callbacks.size, 0)
  assert.deepEqual(session.snapshot(), { ticks: 1 })
  session.reset()
  assert.equal(session.phase, 'idle')
  assert.equal(game.disposed, 1)
  session.dispose()
  assert.equal(session.phase, 'disposed')
  assert.equal(game.disposed, 1)
})

test('a late async load is disposed and cannot replace a newer session', async () => {
  const frames = scheduler()
  const session = new GameSession(60, frames)
  let resolveOld
  let oldSignal
  const old = world()
  const pending = session.start(signal => {
    oldSignal = signal
    return new Promise(resolve => { resolveOld = resolve })
  })
  const current = world()
  await session.start(async () => current)
  resolveOld(old)
  assert.equal(await pending, false)
  assert.equal(oldSignal.aborted, true)
  assert.equal(old.disposed, 1)
  assert.equal(current.disposed, 0)
  assert.equal(frames.callbacks.size, 1)
  session.dispose()
})

test('route disposal cancels loading, and pause invalidates already queued frame callbacks', async () => {
  const frames = scheduler()
  const session = new GameSession(60, frames)
  const game = world()
  await session.start(async () => game)
  const stale = [...frames.callbacks.values()][0]
  session.pause()
  session.resume()
  stale(0)
  assert.equal(frames.callbacks.size, 1)
  assert.equal(game.ticks, 0)
  let resolveLoad
  const late = world()
  const pending = session.start(() => new Promise(resolve => { resolveLoad = resolve }))
  session.dispose()
  resolveLoad(late)
  assert.equal(await pending, false)
  assert.equal(late.disposed, 1)
  assert.equal(session.phase, 'disposed')
  assert.equal(frames.callbacks.size, 0)
})

test('game-over stops ticks and render failures release the world', async () => {
  const frames = scheduler()
  const session = new GameSession(60, frames)
  await session.start(async () => world('game-over'))
  frames.pump(0)
  frames.pump(20)
  assert.equal(session.phase, 'game-over')
  assert.equal(frames.callbacks.size, 0)
  const broken = world()
  broken.render = () => { throw Error('renderer unavailable') }
  assert.equal(await session.start(async () => broken), false)
  assert.equal(session.phase, 'error')
  assert.equal(broken.disposed, 1)
  assert.match(String(session.error), /renderer unavailable/)
})

function saveFixture() {
  const values = new Map()
  const storage = {
    failKey: null,
    getItem: key => values.get(key) ?? null,
    setItem(key, value) {
      if (this.failKey === key) throw Error('quota exceeded')
      values.set(key, value)
    },
  }
  let tail = Promise.resolve()
  const lock = (_key, work) => {
    const next = tail.then(work)
    tail = next.catch(() => {})
    return next
  }
  const codec = {
    parse(value) {
      if (!value || !Number.isSafeInteger(value.events) || value.events < 0) throw Error('invalid fixture')
      return { events: value.events }
    },
  }
  const make = (baseline = 'test-fixture-only') => new SaveStore(storage, lock, codec, baseline, () => new Date('2026-12-07T00:00:00Z'))
  return { values, storage, make }
}

test('save, export and cross-browser import preserve progress and destination revisions', async () => {
  const { make } = saveFixture()
  const store = make()
  await store.save('1', { events: 3 }, 0)
  await store.save('1', { events: 4 }, 1)
  const encoded = store.export('1')
  const other = saveFixture().make()
  const imported = await other.import('2', encoded, 0)
  assert.equal(imported.revision, 1)
  assert.deepEqual(plain(other.load('2').payload), { events: 4 })
  assert.deepEqual(plain(store.loadBackup('1').payload), { events: 3 })
})

test('concurrent tabs serialize writes and stale revisions cannot overwrite progress', async () => {
  const { make } = saveFixture()
  const one = make()
  const two = make()
  const results = await Promise.allSettled([
    one.save('1', { events: 1 }, 0), two.save('1', { events: 2 }, 0),
  ])
  assert.equal(results[0].status, 'fulfilled')
  assert.equal(results[1].status, 'rejected')
  assert.equal(results[1].reason.code, 'conflict')
  assert.equal(one.load('1').payload.events, 1)
})

test('corrupt, wrong-baseline and invalid-payload imports leave the original unchanged', async () => {
  const { make } = saveFixture()
  const store = make()
  await store.save('1', { events: 5 }, 0)
  const original = store.export('1')
  assert.throws(() => store.import('1', original.replace('checksum', 'wrong'), 1), /校验/)
  assert.equal(store.export('1'), original)
  assert.throws(() => make('different-reference').decode(original), /校验/)
  assert.throws(() => store.save('1', { events: -1 }, 1), /invalid/)
  assert.equal(store.export('1'), original)
})

test('quota failure retains primary data and does not report a successful revision', async () => {
  const { make, values, storage } = saveFixture()
  const store = make()
  await store.save('1', { events: 5 }, 0)
  const primary = [...values.keys()][0]
  const original = store.export('1')
  storage.failKey = primary
  await assert.rejects(store.save('1', { events: 6 }, 1), error => error.code === 'unavailable')
  assert.equal(store.export('1'), original)
  assert.equal(store.loadBackup('1').payload.events, 5)
})

test('payload is snapshotted before an asynchronous save and invalid slots are rejected', async () => {
  const store = saveFixture().make()
  const payload = { events: 3 }
  const pending = store.save('1', payload, 0)
  payload.events = 99
  await pending
  assert.equal(store.load('1').payload.events, 3)
  assert.throws(() => store.load('../foreign-game'), /无效/)
})
