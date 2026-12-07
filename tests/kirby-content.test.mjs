import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { validateContent } from '../scripts/kirby/validate-content.mjs'

test('missing reference/content cannot pass merely because all implemented content was listed', () => {
  const report = validateContent({}, { schemaVersion: 1, inventoryComplete: true }, () => Buffer.alloc(0))
  assert.equal(report.ready, false)
  assert.ok(report.errors.some(message => message.includes('rooms')))
  assert.ok(report.errors.some(message => message.includes('26')))
})

test('validator catches broken directed doors, invalid origins and corrupt assets', () => {
  const data = Buffer.from('test-only-resource')
  const manifest = {
    schemaVersion: 1, inventoryComplete: true, inventoryEvidence: ['fixture-only'],
    areas: Array.from({ length: 9 }, (_, i) => `area-${i}`),
    abilities: Array.from({ length: 26 }, (_, i) => `ability-${i}`),
    modes: ['test-only'],
    rooms: [{
      id: 'room', areaId: 'missing', widthPx: 240, heightPx: 160,
      entrances: [{ id: 'entrance' }], exits: [{ id: 'door', toRoom: 'missing', toEntrance: 'entrance' }],
      evidence: ['fixture-only'],
    }],
    moves: [{ id: 'move', abilityId: 'missing', evidence: ['fixture-only'] }],
    enemies: [{ id: 'enemy', evidence: ['fixture-only'] }],
    bossPhases: [{ id: 'phase', evidence: ['fixture-only'] }],
    collectibles: [{ id: 'item', evidence: ['fixture-only'] }],
    assets: [{ id: 'sprite', path: 'assets/a.bin', sha256: createHash('sha256').update(data).digest('hex'), evidence: ['fixture-only'] }],
  }
  const version = { status: 'verified', sampleSha256: 'a'.repeat(64), referenceTickRate: 60, referenceRecording: 'fixture', assetUsageRecord: 'fixture' }
  const report = validateContent(version, manifest, () => Buffer.from('damaged'))
  assert.ok(report.errors.some(message => message.includes('区域不存在')))
  assert.ok(report.errors.some(message => message.includes('不存在的房间')))
  assert.ok(report.errors.some(message => message.includes('能力来源')))
  assert.ok(report.errors.some(message => message.includes('哈希不匹配')))
  manifest.assets[0].path = '../../outside.bin'
  let accessed = false
  const unsafe = validateContent(version, manifest, () => { accessed = true; return data })
  assert.equal(accessed, false)
  assert.ok(unsafe.errors.some(message => message.includes('路径无效')))
})

test('26 unrelated identifiers cannot masquerade as the complete ability inventory', () => {
  const report = validateContent({}, {
    schemaVersion: 1, abilities: Array.from({ length: 26 }, (_, i) => `made-up-${i}`),
  }, () => Buffer.alloc(0))
  assert.equal(report.ready, false)
  assert.ok(report.errors.some(message => message.includes('凑足数量')))
})
