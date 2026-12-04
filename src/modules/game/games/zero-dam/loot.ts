import { itemDef } from './config'
import { grid,insert,makeItem, type Grid } from './inventory'
import { DIFFICULTY_WEIGHTS,LOOT_PROFILES,SEARCH_RANGES,type ContainerKind,type Difficulty } from './loot-config'
export function seedOf(text:string){let n=2166136261;for(const c of text)n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0}
export function randomSeed(seed:number){let n=seed>>>0;return()=>{n=(n+0x6D2B79F5)>>>0;let t=Math.imul(n^(n>>>15),1|n);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296}}
export function weighted(weights:number[],random:()=>number){const total=weights.reduce((a,b)=>a+b,0);if(total<=0)throw Error('空掉落权重');let r=random()*total;for(let i=0;i<weights.length;i++){r-=weights[i];if(r<0)return i}return weights.length-1}
export interface LootRoll {grid:Grid;rolled:number[];skipped:number}
export function generateLoot(kind:ContainerKind,id:string,seed:number,difficulty:Difficulty='normal',risk=1):LootRoll{
 const p=LOOT_PROFILES[kind],rng=randomSeed(seedOf(`${seed}:${id}`)),g=grid(id,p.name,p.w,p.h),rolled:number[]=[];let skipped=0
 const quality=p.quality.map((v,t)=>v*DIFFICULTY_WEIGHTS[difficulty][t]*(1+Math.max(0,risk-1)*Math.max(0,t-1)*.055))
 const count=p.min+Math.floor(rng()*(p.max-p.min+1))
 for(let n=0;n<count;n++){
  const tier=weighted(quality,rng);rolled.push(tier)
  // Only choose from the rolled quality and this container's allowed pool. Never reroll rarity.
  const pool=p.pool.filter(i=>itemDef(i.id).tier===tier)
  if(!pool.length)throw Error(`${kind} 品质 ${tier} 缺少物资`)
  const entry=pool[weighted(pool.map(i=>i.weight),rng)],d=itemDef(entry.id)
  const item=makeItem(d.id,d.kind==='ammo'?15+Math.floor(rng()*31):1)
  item.uid=`loot-${seed.toString(36)}-${id}-${n}`;item.revealed=false;item.rotated=rng()<.35
  if(!insert(g,item)&&!insert(g,{...item,rotated:!item.rotated}))skipped++
 }
 g.search={opened:false,progress:0,current:'',duration:0,kind,seed:seedOf(`${seed}:${id}:search`)}
 return{grid:g,rolled,skipped}
}
export function searchDuration(def:string,kind:ContainerKind,seed:number,uid:string){const d=itemDef(def),rng=randomSeed(seedOf(`${seed}:${uid}`)),[low,high]=SEARCH_RANGES[d.tier];return Math.max(.35,(low+(high-low)*rng()+Math.max(0,d.w*d.h-1)*.07)*(.8+rng()*.4)*LOOT_PROFILES[kind].search)}
/** One authoritative search cursor. Completed items persist; incomplete progress resumes. */
export function searchTick(g:Grid,dt:number){
 const search=g.search;if(!search?.opened)return null
 const item=g.items.find(i=>!i.revealed);if(!item){search.current='';search.progress=0;search.duration=0;return null}
 if(search.current!==item.uid){search.current=item.uid;search.progress=0;search.duration=searchDuration(item.def,search.kind,search.seed,item.uid)}
 search.progress=Math.min(search.duration,search.progress+dt)
 if(search.progress<search.duration)return null
 item.revealed=true;search.current='';search.progress=0;return item
}
