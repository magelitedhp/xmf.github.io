import { ITEMS, KITS, RAID_SECONDS, type Point, type KitId, type Raid } from './model'

export interface Obstacle { x: number; z: number; w: number; d: number; h: number; color: number; type?: 'container' | 'wall' | 'cover' }
export const BUILDINGS = [
  { x: -28, z: 8, w: 22, d: 20, h: 5.2, name: '货运仓库', color: 0x6a7775 },
  { x: 27, z: 3, w: 20, d: 18, h: 4.8, name: '供电车间', color: 0x657474 },
  { x: -7, z: -27, w: 26, d: 17, h: 6, name: '观测站', color: 0x7b827b },
]
export const OBSTACLES: Obstacle[] = []
for (const b of BUILDINGS) {
  OBSTACLES.push({ x: b.x - b.w / 2, z: b.z, w: 0.6, d: b.d, h: b.h, color: b.color, type: 'wall' },
    { x: b.x + b.w / 2, z: b.z, w: 0.6, d: b.d, h: b.h, color: b.color, type: 'wall' })
  for (const side of [-1, 1]) for (const half of [-1, 1]) {
    OBSTACLES.push({ x: b.x + half * (b.w / 4 + 1.1), z: b.z + side * b.d / 2, w: b.w / 2 - 2.2, d: 0.6, h: b.h, color: b.color, type: 'wall' })
  }
}
OBSTACLES.push(
  { x: -8, z: 14, w: 5, d: 12, h: 3.1, color: 0x476c68, type: 'container' },
  { x: 8, z: 3, w: 5, d: 12, h: 3.1, color: 0xa16a45, type: 'container' },
  { x: 7, z: 22, w: 5, d: 7, h: 3.1, color: 0x687578, type: 'container' },
  { x: -28, z: 10, w: 6, d: 2, h: 1.1, color: 0x776348, type: 'cover' },
  { x: -31, z: 4, w: 2, d: 5, h: 1.6, color: 0x776348, type: 'cover' },
  { x: 29, z: 0, w: 7, d: 3, h: 2.2, color: 0x495b59, type: 'cover' },
  { x: 1, z: -28, w: 2, d: 5, h: 1.3, color: 0x766a58, type: 'cover' },
  { x: -11, z: -30, w: 7, d: 1.5, h: 1.1, color: 0x766a58, type: 'cover' },
  { x: 24, z: -26, w: 8, d: 8, h: 7.5, color: 0x87918b, type: 'cover' },
  { x: 37, z: -26, w: 8, d: 8, h: 7.5, color: 0x87918b, type: 'cover' },
  { x: -25, z: -12, w: 11, d: 1, h: 1.2, color: 0x7b8077, type: 'cover' },
  { x: 27, z: 24, w: 11, d: 1, h: 1.2, color: 0x7b8077, type: 'cover' },
  { x: -5, z: -7, w: 7, d: 1, h: 1.3, color: 0x7b8077, type: 'cover' },
)

export const CRATES = [
  { id: 'shore', x: -3, z: 29, tier: 0, name: '岸边补给箱' },
  { id: 'truck', x: 15, z: 31, tier: 0, name: '运输工具箱' },
  { id: 'west', x: -34, z: 30, tier: 0, name: '废弃物资箱' },
  { id: 'cargo-a', x: -24, z: 3, tier: 1, name: '货运保险箱' },
  { id: 'cargo-b', x: -34, z: 14, tier: 1, name: '密封货箱' },
  { id: 'middle', x: 2, z: 12, tier: 0, name: '散落物资箱' },
  { id: 'power-a', x: 22, z: 5, tier: 1, name: '维修备件箱' },
  { id: 'power-b', x: 33, z: 8, tier: 2, name: '电气检测箱' },
  { id: 'office-a', x: -13, z: -24, tier: 2, name: '观测站保险箱' },
  { id: 'office-b', x: -3, z: -32, tier: 3, name: '机密样本箱' },
  { id: 'north', x: -31, z: -35, tier: 1, name: '测绘物资箱' },
  { id: 'tank', x: 31, z: -35, tier: 2, name: '研究员遗留箱' },
]
export const EXITS = [
  { id: 'shore', x: 0, z: 43, name: '南岸接驳点', condition: '开局 45 秒后开放', seconds: 7 },
  { id: 'power', x: 43, z: 1, name: '东侧货运闸', condition: '启动供电车间的发电机', seconds: 10 },
  { id: 'north', x: -40, z: -40, name: '北侧检修通道', condition: '背包占用不超过 6 格', seconds: 5 },
]
export const GENERATOR = { x: 33, z: -1 }
export const PATROLS: Point[][] = [
  [{ x: -25, z: 22 }, { x: -42, z: 18 }, { x: -42, z: -7 }, { x: -26, z: -6 }],
  [{ x: -25, z: 6 }, { x: -23, z: 14 }, { x: -28, z: 16 }, { x: -35, z: 7 }],
  [{ x: 39, z: 12 }, { x: 40, z: 19 }, { x: 43, z: 5 }, { x: 40, z: -8 }],
  [{ x: 23, z: 8 }, { x: 21, z: -3 }, { x: 33, z: -3 }, { x: 32, z: 9 }],
  [{ x: 4, z: -13 }, { x: 17, z: -15 }, { x: 13, z: -36 }, { x: 6, z: -39 }],
  [{ x: -10, z: -25 }, { x: -15, z: -32 }, { x: -4, z: -32 }, { x: -2, z: -23 }],
  [{ x: 31, z: -18 }, { x: 44, z: -18 }, { x: 44, z: -39 }, { x: 31, z: -39 }],
  [{ x: -28, z: -31 }, { x: -39, z: -31 }, { x: -30, z: -44 }, { x: -23, z: -39 }],
]
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

export function blocked(x: number, z: number, radius = 0.45) {
  return Math.abs(x) > 47 - radius || Math.abs(z) > 47 - radius || OBSTACLES.some(o => Math.abs(x - o.x) < o.w / 2 + radius && Math.abs(z - o.z) < o.d / 2 + radius)
}
export function lineBlocked(a: Point, b: Point) {
  const steps = Math.ceil(distance(a, b) / 0.35)
  for (let i = 1; i < steps; i++) if (blocked(a.x + (b.x - a.x) * i / steps, a.z + (b.z - a.z) * i / steps, 0.03)) return true
  return false
}

// A small breadth-first grid lets guards navigate around buildings without walking through walls.
export function findPath(start: Point, end: Point): Point[] {
  const size = 47, step = 2
  const cell = (p: Point) => ({ x: Math.max(0, Math.min(46, Math.round((p.x + 46) / step))), z: Math.max(0, Math.min(46, Math.round((p.z + 46) / step))) })
  const first = cell(start), last = cell(end), from = first.z * size + first.x, to = last.z * size + last.x
  const parents = new Int32Array(size * size).fill(-1), queue = [from]
  parents[from] = from
  for (let head = 0; head < queue.length && parents[to] === -1; head++) {
    const current = queue[head]!, x = current % size, z = Math.floor(current / size)
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx!, nz = z + dz!
      if (nx < 0 || nx >= size || nz < 0 || nz >= size) continue
      const next = nz * size + nx
      if (parents[next] !== -1 || blocked(nx * step - 46, nz * step - 46, 0.5)) continue
      parents[next] = current; queue.push(next)
    }
  }
  if (parents[to] === -1) return []
  const route: Point[] = []
  for (let at = to; at !== from; at = parents[at]!) route.push({ x: at % size * step - 46, z: Math.floor(at / size) * step - 46 })
  return route.reverse()
}

export function createRaid(kitId: KitId, random = Math.random): Raid {
  const kit = KITS.find(k => k.id === kitId)!
  const crates: Record<string, string[]> = {}
  for (const crate of CRATES) {
    const pool = ITEMS.filter(item => item.tier <= Math.min(4, crate.tier + 1) && item.tier >= Math.max(0, crate.tier - 1))
    crates[crate.id] = Array.from({ length: 2 + Math.floor(random() * 2) }, () => pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]!.id)
  }
  return { id: `raid-${Date.now()}-${Math.floor(random() * 1e9)}`, kit: kitId, x: 0, z: 36, yaw: 0, pitch: 0,
    hp: 100, armor: kit.armor, ammo: kit.magazine, reserve: kit.reserve, meds: 2, stamina: 100, time: RAID_SECONDS,
    bag: [], crates, searched: [], power: false, kills: 0,
    enemies: PATROLS.map((route, id) => ({ ...route[0]!, id, hp: id === 5 ? 150 : 85, yaw: 0, alert: 0, patrol: 0 })),
  }
}
