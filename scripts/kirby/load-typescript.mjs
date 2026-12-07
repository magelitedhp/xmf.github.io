import { readFileSync } from 'node:fs'
import { dirname, resolve, relative, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

// Test-only loader, matching the repository's existing TypeScript test approach.
const root = fileURLToPath(new URL('../../src/modules/game/games/kirby-amazing-mirror/', import.meta.url))
const modules = new Map()
export function loadEngine(name) {
  const path = resolve(root, name.endsWith('.ts') ? name : `${name}.ts`)
  const local = relative(root, path)
  if (local.startsWith('..') || isAbsolute(local)) throw new Error('Module must be inside the Kirby source directory')
  if (modules.has(path)) return modules.get(path).exports
  const module = { exports: {} }
  modules.set(path, module)
  const output = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: path,
  })
  const requireLocal = specifier => {
    if (!specifier.startsWith('.')) throw new Error('External test import is not supported')
    return loadEngine(relative(root, resolve(dirname(path), specifier)))
  }
  runInNewContext(output.outputText, {
    module, exports: module.exports, require: requireLocal, AbortController,
  }, { filename: path })
  return module.exports
}
