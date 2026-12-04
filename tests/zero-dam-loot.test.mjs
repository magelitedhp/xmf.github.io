import test from 'node:test'
import assert from 'node:assert/strict'
import {loadData} from '../scripts/zero-dam-data.mjs'
const {LOOT_PROFILES}=loadData('loot-config'),{generateLoot,searchTick}=loadData('loot'),{itemDef}=loadData('config'),inv=loadData('inventory'),state=loadData('state')
test('all 15 container profiles have complete quality pools and valid independent layouts',()=>{
 assert.equal(Object.keys(LOOT_PROFILES).length,15)
 for(const [kind,p] of Object.entries(LOOT_PROFILES)){assert.ok(Math.abs(p.quality.reduce((a,b)=>a+b,0)-100)<1e-8,kind);for(let t=0;t<6;t++)assert.ok(p.pool.some(i=>itemDef(i.id).tier===t),kind+' tier '+t)}
 assert.notEqual(LOOT_PROFILES['large-safe'].w,LOOT_PROFILES['small-safe'].w)
})
test('seeded drops repeat exactly, respect type restrictions and never overlap',()=>{
 for(const kind of Object.keys(LOOT_PROFILES))for(let seed=0;seed<150;seed++){const a=generateLoot(kind,'box',seed),b=generateLoot(kind,'box',seed);assert.equal(JSON.stringify(a),JSON.stringify(b));inv.validateGrid(a.grid,new Set());assert.ok(a.grid.items.every(i=>!i.revealed&&LOOT_PROFILES[kind].pool.some(p=>p.id===i.def)));assert.equal(a.rolled.length,a.grid.items.length+a.skipped)}
})
test('search resumes partially, reveals one item at a time and allows early transfers',()=>{
 const g=generateLoot('large-safe','box',42).grid;g.search.opened=true;const before=JSON.stringify(g.items);searchTick(g,.1);assert.equal(JSON.stringify(g.items),before);assert.ok(g.search.progress>0);const saved=structuredClone(g);searchTick(saved,.1);assert.ok(saved.search.progress>g.search.progress)
 const first=searchTick(saved,10);assert.ok(first.revealed);assert.equal(saved.items.filter(i=>i.revealed).length,1);const bag=inv.grid('bag','bag',12,12);assert.equal(inv.transfer(saved,bag,first.uid),true);const unseen=saved.items[0];assert.equal(inv.transfer(saved,bag,unseen.uid),false);assert.equal(inv.split(saved,unseen.uid),false);for(let n=0;n<10;n++)searchTick(saved,10);assert.ok(saved.items.every(i=>i.revealed));assert.equal(bag.items.filter(i=>i.uid===first.uid).length,1)
})
test('legacy raid migration adds search metadata without changing existing items',()=>{
 const s=state.freshSave(),r=state.createRaid(s,42);s.active=r;s.loadout=null;s.supplies.items=[];s.safe.items=[];for(const g of Object.values(r.containers))delete g.search;delete r.seed;const before=JSON.stringify(Object.values(r.containers).map(g=>g.items));const decoded=state.parseSave(JSON.stringify(s));assert.equal(JSON.stringify(Object.values(decoded.active.containers).map(g=>g.items)),before);assert.ok(Object.values(decoded.active.containers).every(g=>g.search))
})
