import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
const module={exports:{}}
runInNewContext(ts.transpileModule(readFileSync('src/modules/game/games/zero-dam/input.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{module,exports:module.exports})
const {CombatInput}=module.exports
const actionModule={exports:{}}
runInNewContext(ts.transpileModule(readFileSync('src/modules/game/games/zero-dam/weapon-action.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{module:actionModule,exports:actionModule.exports})
const {WeaponAction}=actionModule.exports
test('ADS then fire, and fire then ADS, preserve both buttons and independent releases',()=>{
 for(const order of [[2,3,2,0],[1,3,1,0]]){
  const i=new CombatInput();i.update(order[0]);const edge=i.update(order[1]);assert.equal(i.fire,true);assert.equal(i.aim,true);assert.equal(edge.firePressed,order[0]===2)
  i.update(order[2]);assert.equal(i.fire,order[2]===1);assert.equal(i.aim,order[2]===2);i.update(0);assert.equal(i.buttons,0)
 }
})
test('reload inserts once at the animation marker and cancellation cannot grant late ammunition',()=>{
 const a=new WeaponAction();a.start('reload',2,true);assert.deepEqual([...a.tick(1)],['mag-out']);assert.equal(a.tick(.43).includes('mag-in'),false);assert.equal(a.tick(.02).includes('mag-in'),true);assert.equal(a.tick(.01).includes('mag-in'),false);a.cancel();assert.equal(a.tick(5).length,0)
 a.start('reload',2);a.tick(.5);a.cancel();assert.equal(a.tick(5).includes('mag-in'),false)
})
test('melee damage fires in the strike window once; switching and death cancel pending hits',()=>{
 const a=new WeaponAction();a.start('melee',.7);assert.equal(a.tick(.2).length,0);assert.equal(a.tick(.06).includes('melee-hit'),true);assert.equal(a.tick(.06).includes('melee-hit'),false);assert.equal(a.tick(1).includes('complete'),true)
 a.start('melee',.7);a.cancel();assert.equal(a.tick(1).length,0);a.start('switch',.6);assert.equal(a.tick(.2).includes('equip'),false);assert.equal(a.tick(.1).includes('equip'),true)
})
test('held mouse movement never creates repeated semi-auto trigger edges; blur clears state',()=>{
 const i=new CombatInput();assert.equal(i.update(3).firePressed,true);for(let n=0;n<100;n++)assert.equal(i.update(3).firePressed,false);i.update(2);assert.equal(i.update(3).firePressed,true);i.clear();assert.equal(i.fire,false);assert.equal(i.aim,false)
})
