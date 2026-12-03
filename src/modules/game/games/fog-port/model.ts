export const SAVE_KEY = 'yumo.fog-port.v1'
export const RAID_SECONDS = 600
export const BAG_CAPACITY = 12

export interface Point { x: number; z: number }
export interface Item { id: string; name: string; value: number; slots: number; tier: number; kind: 'supply' | 'tech' | 'relic' }
export const ITEMS: Item[] = [
  { id: 'wire', name: '铜线轴', value: 90, slots: 1, tier: 0, kind: 'supply' },
  { id: 'filter', name: '净水滤芯', value: 130, slots: 1, tier: 0, kind: 'supply' },
  { id: 'tools', name: '精密工具箱', value: 240, slots: 2, tier: 1, kind: 'supply' },
  { id: 'battery', name: '工业电池', value: 190, slots: 2, tier: 1, kind: 'tech' },
  { id: 'radio', name: '加密电台', value: 360, slots: 2, tier: 1, kind: 'tech' },
  { id: 'chip', name: '导航芯片', value: 520, slots: 1, tier: 2, kind: 'tech' },
  { id: 'lens', name: '光学镜组', value: 670, slots: 2, tier: 2, kind: 'tech' },
  { id: 'drive', name: '实验数据盘', value: 840, slots: 1, tier: 3, kind: 'tech' },
  { id: 'watch', name: '领航员怀表', value: 1250, slots: 1, tier: 3, kind: 'relic' },
  { id: 'core', name: '潮汐能源核心', value: 2100, slots: 3, tier: 4, kind: 'relic' },
]
export const itemById = (id: string) => ITEMS.find(item => item.id === id)!
export const bagSlots = (bag: string[]) => bag.reduce((sum, id) => sum + itemById(id).slots, 0)
export const bagValue = (bag: string[]) => bag.reduce((sum, id) => sum + itemById(id).value, 0)

export const KITS = [
  { id: 'scout', name: '轻装侦察', weapon: 'P9 手枪', cost: 0, damage: 34, magazine: 12, reserve: 60, armor: 25, interval: 0.25, recoil: 0.025, description: '基础补给 · 灵活探索', automatic: false },
  { id: 'ranger', name: '巡游突击', weapon: 'AR4 卡宾枪', cost: 450, damage: 29, magazine: 24, reserve: 120, armor: 65, interval: 0.12, recoil: 0.016, description: '自动射击 · 均衡防护', automatic: true },
  { id: 'marksman', name: '远距猎手', weapon: 'MR7 精确步枪', cost: 800, damage: 68, magazine: 8, reserve: 48, armor: 45, interval: 0.52, recoil: 0.04, description: '高威力 · 精确瞄准', automatic: false },
] as const
export type KitId = typeof KITS[number]['id']
export const kitById = (id: KitId) => KITS.find(kit => kit.id === id)!
export interface EnemyState extends Point { id: number; hp: number; yaw: number; alert: number; patrol: number }
export interface Raid extends Point {
  id: string; kit: KitId; yaw: number; pitch: number; hp: number; armor: number
  ammo: number; reserve: number; meds: number; stamina: number; time: number
  bag: string[]; crates: Record<string, string[]>; searched: string[]; enemies: EnemyState[]
  power: boolean; kills: number
}
export interface Save {
  version: 1; revision: number; credits: number; stash: string[]
  runs: number; extracts: number; best: number; active: Raid | null
}
export const freshSave = (): Save => ({ version: 1, revision: 0, credits: 700, stash: [], runs: 0, extracts: 0, best: 0, active: null })

const finite = (value: unknown, min: number, max: number) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
const integer = (value: unknown, min: number, max: number) => finite(value, min, max) && Number.isInteger(value)
const validBag = (value: unknown, max: number): value is string[] => Array.isArray(value) && value.length <= max && value.every(id => ITEMS.some(item => item.id === id))

export function parseSave(text: string): Save {
  if (text.length > 200_000) throw new Error('存档文件过大')
  const data = JSON.parse(text) as Save
  if (!data || data.version !== 1 || !integer(data.revision, 0, 1e12) || !integer(data.credits, 0, 1e12) ||
    !validBag(data.stash, 500) || !integer(data.runs, 0, 1e8) || !integer(data.extracts, 0, data.runs) || !integer(data.best, 0, 1e9)) throw new Error('存档格式不正确')
  const r = data.active
  if (r !== null) {
    if (!r || typeof r.id !== 'string' || r.id.length > 100 || !KITS.some(k => k.id === r.kit) ||
      !finite(r.x, -48, 48) || !finite(r.z, -48, 48) || !finite(r.yaw, -1e9, 1e9) || !finite(r.pitch, -1.3, 1.3) ||
      !finite(r.hp, 0, 100) || !finite(r.armor, 0, 100) || !integer(r.ammo, 0, kitById(r.kit).magazine) ||
      !integer(r.reserve, 0, 1000) || !integer(r.meds, 0, 10) || !finite(r.stamina, 0, 100) || !finite(r.time, 0, RAID_SECONDS) ||
      !validBag(r.bag, BAG_CAPACITY) || bagSlots(r.bag) > BAG_CAPACITY || typeof r.power !== 'boolean' || !integer(r.kills, 0, 12) ||
      !r.crates || typeof r.crates !== 'object' || Array.isArray(r.crates) || Object.keys(r.crates).length > 40 ||
      !Object.entries(r.crates).every(([key, value]) => /^[a-z0-9-]{1,32}$/.test(key) && validBag(value, 8)) ||
      !Array.isArray(r.searched) || r.searched.length > 40 || !r.searched.every(key => typeof key === 'string' && Object.prototype.hasOwnProperty.call(r.crates, key)) ||
      !Array.isArray(r.enemies) || r.enemies.length !== 8 || !r.enemies.every(e => e && integer(e.id, 0, 7) && finite(e.x, -48, 48) &&
        finite(e.z, -48, 48) && finite(e.hp, 0, 200) && finite(e.yaw, -1e9, 1e9) && finite(e.alert, 0, 60) && integer(e.patrol, 0, 10)) ||
      new Set(r.enemies.map(e => e.id)).size !== r.enemies.length) throw new Error('对局存档不完整')
  }
  return data
}

export function settleRaid(save: Save, raid: Raid, extracted: boolean): { save: Save; bonus: number } {
  if (save.active?.id !== raid.id) throw new Error('这场行动已经结算')
  const bonus = extracted ? (raid.bag.some(id => itemById(id).kind === 'tech') ? 250 : 0) + (raid.kills >= 2 ? 200 : 0) : 0
  if (extracted && save.stash.length + raid.bag.length > 500) throw new Error('仓库空间不足')
  return {
    save: { ...save, credits: save.credits + bonus, stash: extracted ? [...save.stash, ...raid.bag] : save.stash,
      runs: save.runs + 1, extracts: save.extracts + Number(extracted), best: Math.max(save.best, extracted ? bagValue(raid.bag) : 0), active: null },
    bonus,
  }
}

export class SaveStore {
  data = freshSave()
  warning = ''
  private persistent = true
  constructor() {
    try {
      const text = localStorage.getItem(SAVE_KEY)
      if (text) this.data = parseSave(text)
    } catch {
      this.persistent = false
      this.warning = '本地存档不可用，本次进度仅保存在当前页面，请使用导出存档。'
    }
  }
  commit(next: Save) {
    const updated: Save = { ...next, revision: this.data.revision + 1 }
    if (this.persistent) {
      let stored: string | null = null
      try { stored = localStorage.getItem(SAVE_KEY) }
      catch { this.warning = '浏览器无法读取存档，请在离开前导出进度。'; this.persistent = false }
      if (stored && parseSave(stored).revision !== this.data.revision) throw new Error('进度已在另一个窗口更新，请重新载入本页。')
      try { if (this.persistent) localStorage.setItem(SAVE_KEY, JSON.stringify(updated)) }
      catch { this.warning = '浏览器无法写入存档，请在离开前导出进度。'; this.persistent = false }
    }
    this.data = updated
    return updated
  }
}
