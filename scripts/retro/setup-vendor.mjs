import { mkdir, readFile, writeFile, cp, copyFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { transform } from 'esbuild'

// Reproducible, minimal offline distribution. No optional all-core npm dependency.
const cache = resolve('.tmp-retro-packages')
const dest = resolve('public/games/retro-console/vendor/emulatorjs-4.2.3')
const packages = [
  ['frontend', 'emulatorjs', '724b90d39c44cfa617b12c43660990abf906343d'],
  ['mgba', 'core-mgba', 'c2bbeff6f549662f5dfaeb716cd57c3cbef0547e'],
  ['fceumm', 'core-fceumm', '3e40b839b56880640b57011608040e5249a98ff9'],
]
await mkdir(cache, { recursive: true })
for (const [folder, name, sha1] of packages) {
  const archive = resolve(cache, `emulatorjs-${name}-4.2.3.tgz`)
  let bytes
  try { bytes = await readFile(archive) } catch {
    const url = `https://registry.npmjs.org/@emulatorjs/${name}/-/${name}-4.2.3.tgz`
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Download failed: ${url}`)
    bytes = Buffer.from(await response.arrayBuffer())
    await writeFile(archive, bytes)
  }
  if (createHash('sha1').update(bytes).digest('hex') !== sha1) throw new Error(`Package checksum mismatch: ${name}`)
  await mkdir(resolve(cache, folder), { recursive: true })
  execFileSync('tar', ['-xzf', archive, '-C', resolve(cache, folder)])
}
await mkdir(dest, { recursive: true })
await cp(resolve(cache, 'frontend/package/data'), resolve(dest, 'data'), { recursive: true })
await copyFile(resolve(cache, 'frontend/package/LICENSE'), resolve(dest, 'LICENSE'))
await mkdir(resolve(dest, 'data/cores/reports'), { recursive: true })
for (const core of ['mgba', 'fceumm']) {
  for (const variant of ['wasm', 'legacy-wasm']) {
    await copyFile(resolve(cache, core, 'package', `${core}-${variant}.data`), resolve(dest, 'data/cores', `${core}-${variant}.data`))
  }
  await copyFile(resolve(cache, core, 'package/reports', `${core}.json`), resolve(dest, 'data/cores/reports', `${core}.json`))
}
const scripts = ['emulator', 'nipplejs', 'shaders', 'storage', 'gamepad', 'GameManager', 'socket.io.min', 'compression']
const source = (await Promise.all(scripts.map(name => readFile(resolve(dest, `data/src/${name}.js`), 'utf8')))).join('\n;\n')
const output = await transform(source, { minify: true, target: 'es2020', legalComments: 'inline' })
await writeFile(resolve(dest, 'data/emulator.min.js'), output.code)
await copyFile(resolve(dest, 'data/emulator.css'), resolve(dest, 'data/emulator.min.css'))
console.log('EmulatorJS 4.2.3 + mGBA/FCEUmm ready (modern and legacy, no threads).')
