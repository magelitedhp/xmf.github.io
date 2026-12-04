import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import ts from 'typescript'
import * as THREE from 'three'
import R from '@dimforge/rapier3d-compat'
import {Pathfinding} from 'three-pathfinding'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {IDBFactory} from 'fake-indexeddb'
function load(name,imports={},globals={}){
 const source=readFileSync(new URL(`../src/modules/game/games/zero-dam/${name}.ts`,import.meta.url),'utf8').replace('import.meta.env.BASE_URL',"'/'")
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const module={exports:{}};runInNewContext(js,{module,exports:module.exports,require:n=>{assert.ok(n in imports,`unexpected import ${n}`);return imports[n]},console,structuredClone,AbortController,...globals});return module.exports
}
const lootConfig=load('loot-config'),catalog=load('loot-catalog'),config=load('config',{'./loot-config':lootConfig,'./loot-catalog':catalog}),inv=load('inventory',{'./config':config,'./loot-config':lootConfig}),loot=load('loot',{'./config':config,'./inventory':inv,'./loot-config':lootConfig}),state=load('state',{'./config':config,'./inventory':inv,'./loot':loot})
function activeSave(){const s=state.freshSave(),r=state.createRaid(s);s.active=r;s.loadout=null;s.supplies.items=[];s.safe.items=[];return s}
test('new deployment transfers unique gear and all supply instances into a valid raid',()=>{
 const s=activeSave(),r=s.active;const decoded=state.parseSave(JSON.stringify(s));assert.equal(decoded.active.enemies.length,18);assert.equal(Object.keys(r.containers).length,20);assert.equal(state.carried(r).flatMap(g=>g.items).length,7)
 assert.ok(Object.values(r.containers).flatMap(g=>g.items).every(i=>!i.revealed))
 assert.equal(r.x,-58);assert.equal(r.z,99)
})
test('inventory drag rejects overlaps and bounds atomically, rotates and changes ownership once',()=>{
 const a=inv.grid('a','a',4,4),b=inv.grid('b','b',4,4),item=inv.makeItem('tools'),other=inv.makeItem('med');inv.insert(a,item);inv.insert(b,other)
 const before=JSON.stringify([a,b]);assert.equal(inv.transfer(a,b,item.uid,0,0),false);assert.equal(inv.transfer(a,b,item.uid,3,3),false);assert.equal(JSON.stringify([a,b]),before)
 assert.equal(inv.transfer(a,b,item.uid,1,0,true),true);assert.equal(a.items.length,0);assert.equal(b.items.filter(i=>i.uid===item.uid).length,1);assert.equal(inv.transfer(a,b,item.uid),false)
 inv.validateGrid(b,new Set());assert.equal(inv.insert(b,item),false)
})
test('stack merge and split preserve exact ammo count; failed split does not consume',()=>{
 const a=inv.grid('a','a',2,2),b=inv.grid('b','b',2,2);const x=inv.makeItem('ammo-556',40),y=inv.makeItem('ammo-556',50);inv.insert(a,x);inv.insert(b,y)
 assert.equal(inv.transfer(a,b,x.uid,0,0),true);assert.equal(b.items[0].count,60);assert.equal(a.items[0].count,30);assert.equal(inv.split(b,y.uid),true);assert.equal(b.items.reduce((n,i)=>n+i.count,0),60)
 const tiny=inv.grid('t','t',1,1);inv.insert(tiny,inv.makeItem('ammo-556',10));assert.equal(inv.split(tiny,tiny.items[0].uid),false);assert.equal(tiny.items[0].count,10)
})
test('unrevealed items cannot be transferred or duplicated',()=>{
 const a=inv.grid('a','a',6,6),b=inv.grid('b','b',6,6),i=inv.makeItem('core');i.revealed=false;inv.insert(a,i);assert.equal(inv.transfer(a,b,i.uid),false);assert.equal(b.items.length,0)
})
test('success settles once with exact ammo, armor and loot; failure retains only safe case',()=>{
 const s=activeSave(),r=s.active;const item=inv.makeItem('core');inv.insert(r.bag,item);r.gear.armor=33;r.gear.magazines.ar=7;r.kills=2;r.time=1100
 const won=state.settle(s,r,true,'南侧公路');assert.equal(won.active,null);assert.equal(won.loadout.armor,33);assert.equal(won.loadout.magazines.ar,7);assert.equal(won.stash.items.filter(i=>i.uid===item.uid).length,1);assert.equal(won.history[0].reason,'南侧公路');assert.throws(()=>state.settle(won,r,true,'重复'))
 const safe=inv.makeItem('watch');inv.insert(r.safe,safe);const failed=state.settle(s,r,false,'阵亡');assert.equal(failed.loadout,null);assert.equal(failed.stash.items.length,0);assert.equal(failed.safe.items[0].uid,safe.uid);assert.equal(failed.history[0].value,0)
})
test('full stash cannot lose or partially settle extracted items',()=>{
 const s=activeSave();for(let n=0;n<240;n++)inv.insert(s.stash,inv.makeItem('watch'));const before=JSON.stringify(s);assert.throws(()=>state.settle(s,s.active,true,'南侧公路'),/仓库/);assert.equal(JSON.stringify(s),before)
})
test('malformed imports reject duplicate ids, overlap, missing containers and unsafe settings',()=>{
 for(const corrupt of [s=>s.settings.scale=100,s=>s.active.gear.magazines.ar=-1,s=>delete s.active.containers.start,s=>s.active.enemies[1].id=0,s=>s.stash.items.push({...s.active.rig.items[0]}),s=>s.active.rig.items.push({...s.active.rig.items[0]})]){const s=activeSave();corrupt(s);assert.throws(()=>state.parseSave(JSON.stringify(s)))}
})
await R.init()
const playerModule=load('player',{'three':THREE,'@dimforge/rapier3d-compat':{default:R}})
test('Rapier controller walks, stops at walls, jumps and changes collision height',()=>{
 const world=new R.World({x:0,y:-18,z:0});world.createCollider(R.ColliderDesc.cuboid(20,.1,20).setTranslation(0,-.1,0));world.createCollider(R.ColliderDesc.cuboid(4,2,.2).setTranslation(0,2,-3));world.step();const p=new playerModule.Player(world),r=activeSave().active;r.x=r.z=0;r.y=.1;p.place(r)
 const step=(keys,n=60)=>{for(let i=0;i<n;i++)p.update(1/60,r,new Set(keys),false,0,{x:0,y:0})};step([],20);assert.ok(p.grounded);p.jump();step([],12);assert.ok(r.y>.5);p.jump();step([],120);assert.ok(r.y<.1);step(['KeyW'],180);assert.ok(r.z> -2.6&&r.z< -2.3);p.setStance('蹲伏');assert.equal(p.height,1.15);p.setStance('趴下');assert.equal(p.height,.7);p.setStance('站立');assert.equal(p.height,1.8);world.free()
})
const noop=()=>{},ctx=new Proxy({},{get:()=>noop,set:()=>true}),document={createElement:()=>({width:256,height:256,getContext:()=>ctx}),pointerLockElement:null}
const mockThree={...THREE,TextureLoader:class{async loadAsync(){return new THREE.Texture()}}}
const opt=load('optimize',{'three':THREE,'three/addons/utils/BufferGeometryUtils.js':{mergeGeometries}})
const containerModels=load('container-model',{'three':THREE,'three/addons/geometries/RoundedBoxGeometry.js':{RoundedBoxGeometry},'./loot-config':lootConfig,'./optimize':opt})
const {DamWorld}=load('world',{'three':mockThree,'@dimforge/rapier3d-compat':{default:R},'three-pathfinding':{Pathfinding},'three/addons/geometries/RoundedBoxGeometry.js':{RoundedBoxGeometry},'three/addons/utils/BufferGeometryUtils.js':{mergeGeometries},'./config':config,'./optimize':opt,'./container-model':containerModels},{document})
let world,physics
test('all outdoor exits and building entrances are connected by the actual nav mesh',async()=>{
 physics=new R.World({x:0,y:-18,z:0});world=new DamWorld(new THREE.Scene(),physics);await world.build()
 for(const target of [...config.EXITS,...config.ZONES.map(z=>({x:z.x,z:z.z+z.d/2+2}))])assert.ok(world.path(config.SPAWNS[0],target).length,JSON.stringify(target))
})
test('physical doors block passage until opened; buildings connect front and rear interiors',()=>{
 const b=config.ZONES[0],ray=new R.Ray({x:b.x,y:1.5,z:b.z+b.d/2+1},{x:0,y:0,z:-1});assert.ok(physics.castRay(ray,2,true));world.setDoor('visitor',true);physics.step();assert.equal(physics.castRay(ray,2,true),null)
 const p=new playerModule.Player(physics),r=activeSave().active;r.x=b.x;r.z=b.z+b.d/2+2;r.y=.1;p.place(r);for(let n=0;n<440;n++)p.update(1/60,r,new Set(['KeyW']),false,0,{x:0,y:0});assert.ok(r.z<b.z-b.d/2,`blocked at ${r.z}`);physics.free()
})
test('administrative stairs physically reach the upper floor',async()=>{
 const worldPhysics=new R.World({x:0,y:-18,z:0}),level=new DamWorld(new THREE.Scene(),worldPhysics);await level.build();const b=config.ZONES.find(z=>z.id==='admin'),p=new playerModule.Player(worldPhysics),r=activeSave().active;r.x=b.x-b.w/2+2.5;r.z=b.z+b.d/2-0.1;r.y=.1;p.place(r);for(let n=0;n<190;n++)p.update(1/60,r,new Set(['KeyW']),false,0,{x:0,y:0});assert.ok(r.y>3.3,`stair collision stopped at ${r.x},${r.y},${r.z}`);worldPhysics.free()
})
test('IndexedDB deployment and settlement persist atomically and reject stale tabs',async()=>{
 const indexedDB=new IDBFactory(),{SaveStore}=load('persistence',{'./state':state},{indexedDB})
 const a=await new SaveStore().open(),b=await new SaveStore().open();await a.commit({...a.data,credits:4321});await assert.rejects(b.commit({...b.data,credits:9999}),/另一窗口/)
 const s=activeSave();s.revision=a.data.revision;await a.commit(s);const c=await new SaveStore().open();assert.equal(c.data.active.id,s.active.id)
 await a.commit(state.settle(a.data,a.data.active,true,'南侧公路'));const d=await new SaveStore().open();assert.equal(d.data.active,null);assert.equal(d.data.history.length,1);assert.equal(d.data.history[0].won,true);a.close();b.close();c.close();d.close()
})
