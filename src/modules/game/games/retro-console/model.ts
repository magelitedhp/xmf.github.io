export type System = 'gba' | 'nes'
export const ENGINE = 'emulatorjs-4.2.3'
export const cores: Record<System, string> = { gba: 'mgba', nes: 'fceumm' }
export interface Rom { id: string; title: string; system: System; size: number; path?: string; blob?: Blob; summary?: string; description?: string; cover?: string; enName?: string; tags?: string[] }
export interface Snapshot { state: Uint8Array; sram: Uint8Array | null }
export interface Save extends Snapshot { id: string; engine: string; core: string; updatedAt: number; revision: number }
export interface SaveRow { id: string; current: Save; previous?: Save }
export const MAX_ROM = 32 * 1024 * 1024
export const MAX_STATE = 8 * 1024 * 1024

export async function digest(data: Uint8Array): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(data)))).map(x => x.toString(16).padStart(2, '0')).join('')
}
export function detectSystem(name: string, bytes: Uint8Array): System {
  if (!bytes.length || bytes.length > MAX_ROM) throw new Error('游戏文件须小于或等于 32 MB。')
  if (/\.(nes|fc)$/i.test(name)) {
    if (bytes.length < 16 || bytes[0] !== 0x4e || bytes[1] !== 0x45 || bytes[2] !== 0x53 || bytes[3] !== 0x1a) throw new Error('FC 文件需要有效的 iNES / NES 2.0 文件头。')
    if ((bytes[7]! & 12) !== 8) {
      const required = 16 + ((bytes[6]! & 4) ? 512 : 0) + bytes[4]! * 16384 + bytes[5]! * 8192
      if (bytes[4] === 0 || bytes.length < required) throw new Error('FC 文件内容不完整。')
    }
    return 'nes'
  }
  if (/\.gba$/i.test(name)) {
    if (bytes.length < 192 || bytes[0xb2] !== 0x96) throw new Error('GBA 文件头无效。')
    let check = 0
    for (let i = 0xa0; i <= 0xbc; i++) check -= bytes[i]!
    if (((check - 0x19) & 255) !== bytes[0xbd]) throw new Error('GBA 文件头校验失败，文件可能损坏。')
    return 'gba'
  }
  throw new Error('请选择 .gba、.nes 或 .fc 文件；压缩包请先解压。')
}
export async function readRom(file: File): Promise<Rom> {
  if (file.size > MAX_ROM) throw new Error('游戏文件不能超过 32 MB。')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const system = detectSystem(file.name, bytes)
  return { id: await digest(bytes), title: file.name.replace(/\.[^.]+$/, ''), system, size: file.size, blob: new Blob([bytes]) }
}
function encode(data: Uint8Array) {
  let text = ''
  for (let i = 0; i < data.length; i += 8192) text += String.fromCharCode(...data.subarray(i, i + 8192))
  return btoa(text)
}
function decode(value: unknown, limit: number): Uint8Array {
  if (typeof value !== 'string' || value.length > Math.ceil(limit / 3) * 4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) throw new Error('进度数据格式无效或超过大小限制。')
  return Uint8Array.from(atob(value), x => x.charCodeAt(0))
}
export async function exportProgress(rom: Rom, snapshot: Snapshot): Promise<Blob> {
  return new Blob([JSON.stringify({ format: 'yumo-retro-save', version: 1, engine: ENGINE, core: cores[rom.system], rom: { id: rom.id, title: rom.title, system: rom.system }, createdAt: new Date().toISOString(), state: encode(snapshot.state), stateHash: await digest(snapshot.state), sram: snapshot.sram ? encode(snapshot.sram) : null, sramHash: snapshot.sram ? await digest(snapshot.sram) : null })], { type: 'application/json' })
}
export async function importProgress(file: Blob, rom: Rom): Promise<Snapshot> {
  if (file.size > 14 * 1024 * 1024) throw new Error('进度文件过大。')
  let data
  try { data = JSON.parse(await file.text()) } catch { throw new Error('无法读取进度文件，请选择导出的 .yumosave 文件。') }
  if (data?.format !== 'yumo-retro-save' || data.version !== 1) throw new Error('不支持此进度文件格式。')
  if (data.rom?.id !== rom.id || data.rom?.system !== rom.system) throw new Error('该进度属于另一个游戏或 ROM 版本，当前进度未更改。')
  if (data.engine !== ENGINE || data.core !== cores[rom.system]) throw new Error('模拟器版本不兼容，当前进度未更改。')
  const state = decode(data.state, MAX_STATE)
  const sram = data.sram === null ? null : decode(data.sram, 1024 * 1024)
  if (!state.length || await digest(state) !== data.stateHash || (sram ? await digest(sram) : null) !== data.sramHash) throw new Error('进度校验失败，文件可能损坏，当前进度未更改。')
  return { state, sram }
}
export const buttons = [
  { id: 'up', label: '上', index: 4 }, { id: 'down', label: '下', index: 5 },
  { id: 'left', label: '左', index: 6 }, { id: 'right', label: '右', index: 7 },
  { id: 'a', label: 'A', index: 8 }, { id: 'b', label: 'B', index: 0 },
  { id: 'l', label: 'L', index: 10 }, { id: 'r', label: 'R', index: 11 },
  { id: 'start', label: 'Start', index: 3 }, { id: 'select', label: 'Select', index: 2 },
] as const
export const actions = [...buttons.map(b => ({ id: b.id as string, label: b.label as string })), { id: 'pause', label: '暂停 / 继续' }, { id: 'save', label: '保存进度' }, { id: 'fullscreen', label: '网页全屏' }]
export const defaultKeys: Record<string, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', a: 'KeyX', b: 'KeyZ', l: 'KeyA', r: 'KeyS', start: 'Enter', select: 'ShiftRight', pause: 'KeyP', save: 'F6', fullscreen: 'KeyF' }
export function keyLabel(code: string) { return ({ ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: '空格', ShiftRight: '右 Shift', ShiftLeft: '左 Shift' } as Record<string, string>)[code] || code.replace(/^(Key|Digit)/, '') }
export function bindKey(keys: Record<string, string>, action: string, code: string): Record<string, string> {
  if (!actions.some(a => a.id === action) || !/^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space|Enter|Shift(Left|Right)|F[6-9]|F10|Numpad[0-9])$/.test(code)) throw new Error('请选择字母、数字、方向键、空格、回车、Shift 或 F6–F10。Esc 用于取消。')
  const duplicate = actions.find(a => a.id !== action && keys[a.id] === code)
  if (duplicate) throw new Error(`此按键已用于「${duplicate.label}」，请先更改该项。`)
  return { ...keys, [action]: code }
}
