import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'

const id = 'virtual:retro-catalog'
export function readRetroCatalog(directory: string) {
  const result: { id: string; title: string; system: string; size: number; path: string; cover?: string; summary?: string; description?: string; enName?: string; tags?: string[] }[] = []
  function visit(folder: string) {
    if (!existsSync(folder)) return
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue
      const file = path.join(folder, entry.name)
      if (entry.isDirectory()) { visit(file); continue }
      if (!entry.isFile() || !/\.(gba|nes|fc)$/i.test(file)) continue
      const data = readFileSync(file)
      const system = /\.gba$/i.test(file) ? 'gba' : 'nes'
      if (data.length > 32 * 1024 * 1024) throw new Error(`ROM exceeds 32 MiB: ${file}`)
      if (system === 'gba') {
        let check = -0x19
        for (let i = 0xa0; i <= 0xbc; i++) check -= data[i] || 0
        if (data.length < 192 || data[0xb2] !== 0x96 || (check & 255) !== data[0xbd]) throw new Error(`Invalid GBA header: ${file}`)
      } else if (data.length < 16 || data.subarray(0, 4).toString('hex') !== '4e45531a') throw new Error(`Invalid iNES header: ${file}`)
      const metadataFile = file.replace(/\.[^.]+$/, '.json')
      const metadata = existsSync(metadataFile) ? JSON.parse(readFileSync(metadataFile, 'utf8')) : {}
      const text = (key: string) => typeof metadata?.[key] === 'string' ? metadata[key].trim() : undefined
      let cover: string | undefined
      const publicRoot = path.resolve(directory, '../../..')
      if (text('cover')) {
        const image = path.resolve(folder, text('cover')!)
        const relative = path.relative(publicRoot, image)
        if (!relative.startsWith('..') && !path.isAbsolute(relative) && /\.(png|jpe?g|webp|svg)$/i.test(image) && existsSync(image)) cover = relative.split(path.sep).map(encodeURIComponent).join('/')
      }
      result.push({ id: createHash('sha256').update(data).digest('hex'), title: text('title') || entry.name.replace(/\.[^.]+$/, ''), system, size: data.length, path: path.relative(directory, file).split(path.sep).map(encodeURIComponent).join('/'), cover, summary: text('summary'), description: text('description'), enName: text('enName'), tags: Array.isArray(metadata?.tags) ? metadata.tags.filter((tag: unknown) => typeof tag === 'string').slice(0, 5) : undefined })
    }
  }
  visit(directory)
  return result.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN')).filter((rom, i, all) => all.findIndex(x => x.id === rom.id) === i)
}
export function retroCatalog(): Plugin {
  let directory = ''
  return {
    name: 'retro-catalog',
    configResolved(config) { directory = path.resolve(config.publicDir, 'games/retro-console/roms') },
    resolveId(source) { if (source === id) return '\0' + id },
    load(source) { if (source === '\0' + id) return `export default ${JSON.stringify(readRetroCatalog(directory))}` },
    configureServer(server) {
      const resources = path.dirname(directory)
      server.watcher.add(resources)
      const refresh = (file: string) => {
        const relative = path.relative(resources, file)
        if (relative.startsWith('..') || path.isAbsolute(relative) || relative.startsWith('vendor') || !/\.(gba|nes|fc|json|png|jpe?g|webp|svg)$/i.test(file)) return
        const module = server.moduleGraph.getModuleById('\0' + id)
        if (module) server.moduleGraph.invalidateModule(module)
        server.ws.send({ type: 'full-reload', path: '*' })
      }
      server.watcher.on('add', refresh).on('change', refresh).on('unlink', refresh)
      server.httpServer?.once('close', () => { server.watcher.off('add', refresh).off('change', refresh).off('unlink', refresh) })
    },
  }
}
