import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import ts from 'typescript'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import {loadData} from '../scripts/zero-dam-data.mjs'
const state=loadData('state'),config=loadData('config'),inventory=loadData('inventory')
await R.init()
class RendererStub {
 camera=new T.PerspectiveCamera(75,1,.05,500);scene=new T.Scene();targets=[];actors=new Map();ads=1;shots=0;impacts=0;muzzles=0
 constructor(){this.camera.position.set(0,1.6,0);this.camera.updateMatrixWorld()}
 shot(point,normal,enemy,fireWeapon=true){this.shots++;if(fireWeapon)this.muzzles++} impact(){this.impacts++} cancelWeaponAnimation(){} play(){} armAction(){} setWeapon(){}
}
class AudioStub{events=[];play(kind){this.events.push(kind)}shot(){this.events.push('shot')}unlock(){}}
function setup(){
 const win=new EventTarget(),doc=new EventTarget(),canvas=new EventTarget();canvas.focus=()=>{};canvas.setPointerCapture=()=>{};doc.pointerLockElement=canvas;doc.exitPointerLock=()=>{doc.pointerLockElement=null}
 const imports={'three':T,'@dimforge/rapier3d-compat':{default:R},'./config':config,'./state':state,'./inventory':inventory,'./loot-config':loadData('loot-config'),'./loot':loadData('loot'),'./input':loadData('input'),'./weapon-action':loadData('weapon-action'),'./persistence':{},'./world':{},'./player':{},'./render':{Renderer:RendererStub},'./audio':{AudioBus:AudioStub}}
 const module={exports:{}},source=readFileSync('src/modules/game/games/zero-dam/engine.ts','utf8').replaceAll('import.meta.env.DEV','true')
 runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports,require:n=>imports[n],window:win,document:doc,AbortController,structuredClone,HTMLInputElement:class{},HTMLSelectElement:class{},console})
 const save=state.freshSave(),raid=state.createRaid(save,37);save.active=raid;const store={data:save,async commit(s){this.data=s;return s}}
 const game=new module.exports.Game(canvas,store,()=>{});game.raid=raid;game.phase='playing';raid.x=raid.z=0;raid.y=0;raid.enemies.forEach(e=>e.hp=0);game.physics=new R.World({x:0,y:-18,z:0});game.world={doors:new Map(),crateColliders:new Map(),surfaceAt:()=>'stone'};game.player={velocity:new T.Vector3(),sprint:false,height:1.8,stance:'站立',update(){}};game.updateEnemy=()=>{};game.bind()
 const mouse=(type,buttons)=>{const e=new Event(type,{cancelable:true});Object.assign(e,{buttons,button:buttons===2?2:0});(type==='mouseup'?win:canvas).dispatchEvent(e)}
 const step=(seconds)=>{for(let t=0;t<seconds;t+=.01)game.tick(.01)}
 return {game,raid,mouse,step,win,dispose:()=>{game.controller.abort();game.physics.free()}}
}
test('actual bound mouse handlers fire automatically while right button remains held, in both press orders',()=>{
 for(const first of [1,2]){const {game,raid,mouse,step,dispose}=setup();mouse('mousedown',first);mouse('mousedown',3);step(.3);assert.equal(game.aim,true);assert.ok(raid.gear.magazines.ar<=26);assert.equal(game.adsShotCount,30-raid.gear.magazines.ar);mouse('mouseup',2);const n=game.ammo;step(.3);assert.equal(game.ammo,n);assert.equal(game.aim,true);mouse('mouseup',0);assert.equal(game.aim,false);dispose()}
})
test('semi-auto requires a new trigger edge and empty magazines do not auto-reload',()=>{
 const {game,raid,mouse,step,dispose}=setup();raid.mode=2;mouse('mousedown',3);step(1);assert.equal(game.ammo,29);mouse('mouseup',2);mouse('mousedown',3);assert.equal(game.ammo,28);raid.gear.magazines.ar=0;step(.2);mouse('mouseup',2);mouse('mousedown',3);assert.ok(game.audio.events.includes('empty'));assert.equal(game.weaponAction.current,null);dispose()
})
test('reload preserves held ADS and transfers exact ammunition at insertion, not before',()=>{
 const {game,raid,mouse,step,dispose}=setup();raid.gear.magazines.ar=7;mouse('mousedown',2);const reserve=()=>state.carried(raid).flatMap(g=>g.items).filter(i=>i.def==='ammo-556').reduce((n,i)=>n+i.count,0);const before=reserve();game.reload();step(1.5);assert.equal(game.ammo,7);step(.2);assert.equal(game.ammo,30);assert.equal(reserve(),before-23);assert.equal(game.aim,true);game.equip(2);step(.7);assert.equal(raid.slot,2);assert.equal(raid.gear.magazines.ar,30);dispose()
})
test('melee uses timed forward collision, damages once, and cannot hit through a wall or behind the player',()=>{
 for(const blocked of [false,true]){const {game,raid,step,dispose}=setup();raid.slot=3;const e=raid.enemies[0];Object.assign(e,{hp:100,armor:0,x:0,z:-1.7});const mesh=new T.Mesh(new T.BoxGeometry(.6,1.8,.5),new T.MeshBasicMaterial());mesh.position.set(0,.9,-1.7);mesh.userData.enemyId=0;game.renderer.scene.add(mesh);game.renderer.targets=[mesh];if(blocked)game.physics.createCollider(R.ColliderDesc.cuboid(2,2,.1).setTranslation(0,1,-.7));game.physics.step();game.melee();step(.2);assert.equal(e.hp,100);step(.08);assert.equal(e.hp,blocked?100:45);step(.2);assert.equal(e.hp,blocked?100:45);dispose()}
 const {game,raid,step,dispose}=setup();raid.slot=3;const e=raid.enemies[0];e.hp=100;e.x=0;e.z=1;game.melee();step(.8);assert.equal(e.hp,100);dispose()
})
test('opening an inventory or losing focus clears held input and pending melee damage',()=>{
 const {game,mouse,win,dispose}=setup();mouse('mousedown',3);game.inventory();assert.equal(game.aim,false);assert.equal(game.firing,false);assert.equal(game.input.buttons,0);game.phase='playing';game.raid.slot=3;game.melee();win.dispatchEvent(new Event('blur'));assert.equal(game.weaponAction.current,null);assert.equal(game.phase,'paused');dispose()
})

test('semi-auto buffers one trigger through sprint recovery and cancels it when opening UI',()=>{
 for(const cancel of [false,true]){const {game,raid,mouse,step,dispose}=setup();raid.mode=2;game.player.sprint=true;game.player.update=()=>{game.player.sprint=false};mouse('mousedown',1);assert.equal(game.ammo,30);if(cancel)game.inventory();step(.5);assert.equal(game.ammo,cancel?30:29);step(.5);assert.equal(game.ammo,cancel?30:29);dispose()}
})

test('shotgun resolves all pellets but spends one shell and plays the weapon effect once',()=>{
 const {game,raid,mouse,dispose}=setup();raid.gear.primary='shotgun';raid.gear.magazines.shotgun=7;mouse('mousedown',1);assert.equal(game.ammo,6);assert.equal(game.renderer.shots,8);assert.equal(game.renderer.muzzles,1);dispose()
})
