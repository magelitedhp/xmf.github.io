import { readFileSync, realpathSync } from 'node:fs'
import { resolve, relative, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

const project = fileURLToPath(new URL('../../', import.meta.url))
const reference = resolve(project, 'source/kirby-amazing-mirror/reference')
const expectedAbilities = ['beam', 'bomb', 'burning', 'cook', 'crash', 'cupid', 'cutter', 'fighter', 'fire', 'hammer', 'ice', 'laser', 'magic', 'master', 'mini', 'missile', 'parasol', 'sleep', 'smash', 'spark', 'stone', 'sword', 'throw', 'tornado', 'ufo', 'wheel']

/** A readiness check, not a claim of gameplay/visual fidelity. */
export function validateContent(version, manifest, readAsset) {
  const errors = []
  if (version.status !== 'verified') errors.push('原版基线尚未锁定和验证')
  if (!/^[a-f0-9]{64}$/i.test(version.sampleSha256 ?? '')) errors.push('缺少原版样本 SHA-256')
  if (!Number.isFinite(version.referenceTickRate) || version.referenceTickRate <= 0) errors.push('缺少实测逻辑时间基准')
  if (!version.referenceRecording) errors.push('缺少原版运行记录')
  if (!version.assetUsageRecord) errors.push('缺少资源来源与使用记录')
  if (manifest.schemaVersion !== 1) errors.push('内容清单版本不支持')
  if (manifest.inventoryComplete !== true) errors.push('完整内容清单尚未冻结')
  if (!Array.isArray(manifest.inventoryEvidence) || !manifest.inventoryEvidence.length) errors.push('缺少完整清单的证据')

  const categories = ['areas', 'abilities', 'modes', 'rooms', 'moves', 'enemies', 'bossPhases', 'collectibles', 'assets']
  const ids = new Map()
  for (const category of categories) {
    const records = manifest[category]
    if (!Array.isArray(records) || !records.length) {
      errors.push(`缺少 ${category} 全量数据；空清单不能视为完成`)
      continue
    }
    const seen = new Set()
    for (const record of records) {
      const id = typeof record === 'string' ? record : record?.id
      if (typeof id !== 'string' || !id || seen.has(id)) errors.push(`${category} 存在缺失或重复 ID`)
      seen.add(id)
    }
    ids.set(category, seen)
  }
  if (ids.get('abilities')?.size !== 26) errors.push('复制能力目录必须包含本作 26 种能力')
  if (expectedAbilities.some(id => !ids.get('abilities')?.has(id))) errors.push('复制能力目录存在缺项，不能用其他 ID 凑足数量')
  if (ids.get('areas')?.size !== 9) errors.push('主要区域目录必须包含九个区域')

  for (const room of manifest.rooms ?? []) {
    if (typeof room !== 'object' || !room) { errors.push('房间数据不能只有名称'); continue }
    if (!ids.get('areas')?.has(room.areaId)) errors.push(`${room.id} 的区域不存在`)
    if (!Number.isInteger(room.widthPx) || room.widthPx <= 0 || !Number.isInteger(room.heightPx) || room.heightPx <= 0) {
      errors.push(`${room.id} 的尺寸无效`)
    }
    if (!Array.isArray(room.entrances) || !room.entrances.length) errors.push(`${room.id} 缺少入口`)
    if (!Array.isArray(room.exits)) errors.push(`${room.id} 缺少出口清单`)
    for (const exit of room.exits ?? []) {
      const target = manifest.rooms.find(candidate => candidate?.id === exit.toRoom)
      if (!target) errors.push(`${room.id}/${exit.id} 指向不存在的房间`)
      else if (!target.entrances?.some(entrance => entrance.id === exit.toEntrance)) {
        errors.push(`${room.id}/${exit.id} 指向不存在的入口`)
      }
    }
  }
  for (const move of manifest.moves ?? []) {
    if (!ids.get('abilities')?.has(move?.abilityId)) errors.push(`${move?.id ?? '动作'} 没有有效的能力来源`)
  }
  for (const category of ['rooms', 'moves', 'enemies', 'bossPhases', 'collectibles', 'assets']) {
    for (const entry of manifest[category] ?? []) {
      if (!Array.isArray(entry?.evidence) || !entry.evidence.length) errors.push(`${category}/${entry?.id ?? '?'} 缺少参考证据`)
    }
  }
  for (const asset of manifest.assets ?? []) {
    if (typeof asset?.path !== 'string' || isAbsolute(asset.path) || asset.path.includes('\\')
      || asset.path.split('/').some(part => part === '..' || part === '.') || /^[a-z]+:/i.test(asset.path)) {
      errors.push(`${asset?.id ?? '?'} 资源路径无效`)
      continue
    }
    if (!/^[a-f0-9]{64}$/i.test(asset.sha256 ?? '')) {
      errors.push(`${asset.id} 缺少资源 SHA-256`)
      continue
    }
    try {
      const bytes = readAsset(asset.path)
      const hash = createHash('sha256').update(bytes).digest('hex')
      if (hash !== asset.sha256.toLowerCase()) errors.push(`${asset.id} 的资源哈希不匹配`)
    } catch { errors.push(`${asset.id} 的资源无法读取`) }
  }
  return { ready: errors.length === 0, errors, gamepad: 'deferred-by-user' }
}

export function checkLocalContent() {
  const version = JSON.parse(readFileSync(resolve(reference, 'version.json'), 'utf8'))
  const manifest = JSON.parse(readFileSync(resolve(reference, 'content-manifest.json'), 'utf8'))
  const assetRoot = resolve(project, 'public/games/kirby-amazing-mirror')
  return validateContent(version, manifest, path => {
    const target = realpathSync(resolve(assetRoot, path))
    const inside = relative(realpathSync(assetRoot), target)
    if (inside.startsWith('..') || isAbsolute(inside)) throw Error('Asset escapes game directory')
    return readFileSync(target)
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const report = checkLocalContent()
    console.log(JSON.stringify(report, null, 2))
    if (!report.ready) process.exitCode = 1
  } catch (error) {
    console.error(`内容校验无法完成：${error.message}`)
    process.exitCode = 1
  }
}
