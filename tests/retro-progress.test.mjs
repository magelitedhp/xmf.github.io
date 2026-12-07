import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import 'fake-indexeddb/auto'
import { makeNesFixture } from '../scripts/retro/nes-fixture.mjs'

async function load(file) {
  const result = await build({ entryPoints: [file], bundle: true, write: false, platform: 'node', format: 'esm', target: 'es2022' })
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'))
}
const model = await load('src/modules/game/games/retro-console/model.ts')
const storage = await load('src/modules/game/games/retro-console/storage.ts')
const rom = { id: 'a'.repeat(64), system: 'gba', title: '测试卡带', size: 16 }
const snapshot = { state: new Uint8Array([1, 9, 5, 2]), sram: new Uint8Array([4, 3, 2, 1]) }

test('progress roundtrip preserves both instant state and battery save, excludes ROM', async () => {
  const blob = await model.exportProgress(rom, snapshot)
  assert.deepEqual(await model.importProgress(blob, rom), snapshot)
  const data = JSON.parse(await blob.text())
  assert.deepEqual(Object.keys(data.rom).sort(), ['id', 'system', 'title'])
  assert.equal(data.engine, model.ENGINE)
})
test('wrong ROM, core/version, corruption and malformed packages are rejected', async () => {
  const blob = await model.exportProgress(rom, snapshot)
  await assert.rejects(model.importProgress(blob, { ...rom, id: 'b'.repeat(64) }), /另一个游戏/)
  for (const change of [{ engine: 'future-version' }, { core: 'fceumm' }, { state: 'AAAA' }, { sramHash: 'wrong' }, { state: '**' }, { state: '' }]) {
    const data = { ...JSON.parse(await blob.text()), ...change }
    await assert.rejects(model.importProgress(new Blob([JSON.stringify(data)]), rom))
  }
  await assert.rejects(model.importProgress(new Blob(['null']), rom), /格式/)
  await assert.rejects(model.importProgress(new Blob(['{']), rom), /无法读取/)
})
test('games without battery memory still support portable progress', async () => {
  const data = { state: snapshot.state, sram: null }
  assert.deepEqual(await model.importProgress(await model.exportProgress(rom, data), rom), data)
})
test('ROM headers reject mislabeled and truncated files; real Kirby header passes', async () => {
  assert.equal(model.detectSystem('test.fc', makeNesFixture()), 'nes')
  assert.throws(() => model.detectSystem('test.nes', makeNesFixture().slice(0, 200)), /不完整/)
  assert.throws(() => model.detectSystem('test.gba', makeNesFixture()), /无效/)
  assert.throws(() => model.detectSystem('test.zip', makeNesFixture()), /解压/)
  const kirby = await readFile('public/games/retro-console/roms/gba/星之卡比 - 镜之迷宫（汉化版）.gba')
  assert.equal(model.detectSystem('kirby.GBA', kirby), 'gba')
  assert.equal(await model.digest(kirby), 'b3f8d9c1403a6124d537ebe65fb7f2f554c291701d36ae64629c72e1fd15fe16')
  kirby[0xbd] ^= 1
  assert.throws(() => model.detectSystem('kirby.gba', kirby), /校验失败/)
})
test('key remapping rejects duplicates and browser reserved keys without mutating input', () => {
  const keys = { ...model.defaultKeys }
  assert.equal(model.bindKey(keys, 'a', 'KeyJ').a, 'KeyJ')
  assert.equal(keys.a, 'KeyX')
  assert.throws(() => model.bindKey(keys, 'a', 'KeyZ'), /已用于/)
  assert.throws(() => model.bindKey(keys, 'a', 'F5'), /请选择/)
  assert.throws(() => model.bindKey(keys, 'unknown', 'KeyJ'))
})
test('IndexedDB atomic saves reject stale writers, preserve pre-import backup and keep ROM progress after removal', async () => {
  await storage.putRom({ ...rom, blob: new Blob(['rom']) })
  assert.equal((await storage.listRoms())[0].id, rom.id)
  const first = await storage.writeSave(rom, snapshot, 0)
  const secondData = { state: new Uint8Array([7, 8]), sram: null }
  const second = await storage.writeSave(rom, secondData, first.revision, true)
  await assert.rejects(storage.writeSave(rom, snapshot, first.revision), /另一个标签页/)
  const row = await storage.getSave(rom.id)
  assert.deepEqual(row.current.state, secondData.state)
  assert.deepEqual(row.previous.state, snapshot.state)
  const results = await Promise.allSettled([storage.writeSave(rom, snapshot, second.revision), storage.writeSave(rom, secondData, second.revision)])
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1)
  assert.equal(results.filter(r => r.status === 'rejected').length, 1)
  await storage.deleteRom(rom.id)
  assert.equal((await storage.listRoms()).length, 0)
  assert.ok(await storage.getSave(rom.id))
})
