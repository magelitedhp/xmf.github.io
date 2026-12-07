import catalog from 'virtual:retro-catalog'
import type { Rom } from './model'

export function mergeLibrary(local: Rom[]) {
  return [...catalog, ...local.filter(rom => !catalog.some(item => item.id === rom.id))]
}
export function romCard(rom: Rom) {
  const system = rom.system === 'gba' ? 'GBA' : 'FC / NES'
  return {
    slug: rom.id,
    name: rom.title,
    enName: rom.enName || `${system} · CARTRIDGE COLLECTION`,
    genre: `${system} · ${rom.path ? '经典卡带' : '我的收藏'}`,
    summary: rom.summary || `在浏览器中重温《${rom.title}》。支持键盘与触屏、全屏游玩，保存进度后随时继续冒险。`,
    description: rom.description || rom.summary || `打开《${rom.title}》，体验 ${system} 卡带游戏。可以自定义按键、切换全屏，以及导入导出游戏进度。`,
    cover: rom.cover || 'games/retro-console/cover.svg',
    tags: rom.tags?.length ? rom.tags : [system, '即时存档', '键盘 / 触屏'],
  }
}
