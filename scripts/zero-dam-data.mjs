import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import ts from 'typescript'
const cache=new Map()
export function loadData(name){
 if(cache.has(name))return cache.get(name)
 const module={exports:{}};cache.set(name,module.exports)
 const source=readFileSync(new URL(`../src/modules/game/games/zero-dam/${name}.ts`,import.meta.url),'utf8').replaceAll('import.meta.env.BASE_URL',"'/'")
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 runInNewContext(js,{module,exports:module.exports,require:n=>{if(!n.startsWith('./'))throw Error('Unexpected dependency '+n);return loadData(n.slice(2))},console,structuredClone,Date,Math,Set,Map})
 return module.exports
}
