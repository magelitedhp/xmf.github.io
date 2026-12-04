import { generateLoot, seedOf } from './loot'
import { CONTAINERS, DURATION, ITEMS, SPAWNS, WEAPONS, ZONES, type WeaponId } from './config'
import { grid, insert, makeItem, uid, validateGrid, value, type Grid } from './inventory'
export interface Equipment { primary:WeaponId; secondary:WeaponId; armor:number; helmet:number; attachments:string[]; magazines:Record<string,number> }
export interface Enemy { id:number; x:number; z:number; hp:number; armor:number; yaw:number; state:string; weapon:WeaponId; ammo:number; timer:number; memory:{x:number;z:number}|null; kind:string; loot:Grid; target:number; searched:boolean }
export interface Raid { seed?:number; drops?:{id:string;x:number;y:number;z:number}[]; id:string; time:number; x:number;y:number;z:number;yaw:number;pitch:number;hp:number;stamina:number;bleed:number;pain:number;gear:Equipment;bag:Grid;rig:Grid;pockets:Grid;safe:Grid;containers:Record<string,Grid>;enemies:Enemy[];doors:Record<string,boolean>;power:boolean;randomExit:boolean;kills:number;searched:number;slot:1|2|3;mode:number;grenades:{x:number;y:number;z:number;vx:number;vy:number;vz:number;life:number}[];paid:boolean }
export interface Settings { sensitivity:number; volume:number; music:number; ambient:number; effects:number; quality:'low'|'medium'|'high'|'ultra'; scale:number; shadows:boolean; fps:number; difficulty:'easy'|'normal'|'hard' }
export interface RecordEntry { id:string; won:boolean; reason:string; value:number; kills:number; seconds:number; at:string }
export interface Save { version:1; revision:number; credits:number; xp:number; stash:Grid; loadout:Equipment|null; supplies:Grid; safe:Grid; active:Raid|null; history:RecordEntry[]; settings:Settings; contracts:{electronics:number;kills:number;claimed:string[]} }
export const basicGear=():Equipment=>({primary:'ar',secondary:'pistol',armor:100,helmet:65,attachments:[],magazines:{ar:30,pistol:15}})
export function supplies(){const g=grid('supplies','出击补给',6,5);for(const [id,n] of [['ammo-556',60],['ammo-556',60],['ammo-9mm',45],['med',2],['bandage',2],['repair',1],['grenade',2]] as [string,number][])insert(g,makeItem(id,n));return g}
export const freshSave=():Save=>({version:1,revision:0,credits:5000,xp:0,stash:grid('stash','仓库',12,20),loadout:basicGear(),supplies:supplies(),safe:grid('safe','安全箱',2,2),active:null,history:[],settings:{sensitivity:1,volume:.65,music:.2,ambient:.35,effects:.65,quality:'medium',scale:1,shadows:true,fps:60,difficulty:'normal'},contracts:{electronics:0,kills:0,claimed:[]}})
export const carried=(r:Raid)=>[r.bag,r.rig,r.pockets]
export function createRaid(save:Save,seed=Math.floor(Math.random()*4294967296)):Raid{
 if(!save.loadout)throw Error('请先领取救济装备或完成整备')
 const spawn=save.history.length?SPAWNS[Math.floor(Math.random()*SPAWNS.length)]:SPAWNS[0], gear=structuredClone(save.loadout)
 const containers:Record<string,Grid>={}
 for(const c of CONTAINERS)containers[c.id]=generateLoot(c.kind,c.id,seed,save.settings.difficulty,c.tier).grid
 const enemies:Enemy[]=ZONES.flatMap((z,zone)=>[0,1,2].map((n)=>{const kind=zone===5&&n===1?'首领':zone===3?'精英':n===2?'干员':zone===4?'重装':'巡逻';const weapon:WeaponId=kind==='首领'?'dmr':kind==='干员'?'smg':'ar';const loot=generateLoot('enemy',`enemy-${zone*3+n}`,seed,save.settings.difficulty,z.risk).grid;insert(loot,makeItem(`weapon-${weapon}`));insert(loot,makeItem(`ammo-${WEAPONS[weapon].ammo}`,30));insert(loot,makeItem('med'));for(const item of loot.items)item.revealed=false;return {id:zone*3+n,x:z.x+(n-1)*9,z:z.z-14,hp:kind==='首领'?220:kind==='重装'?140:100,armor:kind==='首领'?100:50,yaw:Math.PI,state:'巡逻',weapon,ammo:30,timer:0,memory:null,kind,loot,target:0,searched:false}}))
 // The visitor-center perimeter is quiet; the first hostile contact is north of the entrance.
 enemies[0].x=-44;enemies[0].z=60;enemies[1].x=-75;enemies[1].z=55;enemies[2].x=-83;enemies[2].z=45
 const bag=grid('bag','背包',6,6),rig=grid('rig','胸挂',4,3),pockets=grid('pockets','口袋',4,1)
 for(const i of save.supplies.items)if(!insert(rig,i))insert(bag,i)
 return {seed,id:uid(),time:DURATION,...spawn,y:.1,yaw:0,pitch:0,hp:100,stamina:100,bleed:0,pain:0,gear,bag,rig,pockets,safe:structuredClone(save.safe),containers,enemies,doors:{},power:false,randomExit:Math.random()>.35,kills:0,searched:0,slot:1,mode:0,grenades:[],paid:false}
}
export function settle(save:Save,raid:Raid,won:boolean,reason:string):Save{
 if(save.active?.id!==raid.id||save.history.some(h=>h.id===raid.id))throw Error('行动已经结算')
 const next=structuredClone(save), gains=carried(raid).reduce((n,g)=>n+value(g),0)
 if(won){for(const g of carried(raid))for(const i of g.items)if(!insert(next.stash,i))throw Error('仓库空间不足，请先返回大厅整理仓库，再继续撤离');next.loadout=structuredClone(raid.gear);next.supplies=grid('supplies','出击补给',6,5);next.contracts.electronics+=[...carried(raid),raid.safe].flatMap(g=>g.items).filter(i=>['chip','radio','drive','battery'].includes(i.def)&&![...save.safe.items,...(save.active?.safe.items??[])].some(old=>old.uid===i.uid)).length;next.contracts.kills+=raid.kills}
 else {next.loadout=null;next.supplies=grid('supplies','出击补给',6,5)}
 next.safe=structuredClone(raid.safe);next.active=null;next.xp+=won?250+raid.kills*80:raid.kills*40
 next.history.unshift({id:raid.id,won,reason,value:won?gains:0,kills:raid.kills,seconds:Math.round(DURATION-raid.time),at:new Date().toISOString()});next.history=next.history.slice(0,100)
 return next
}
export function parseSave(raw:string):Save{
 if(raw.length>2_000_000)throw Error('存档过大');const s=JSON.parse(raw) as Save
 const finite=(n:unknown,min=0,max=1e9)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max
 if(!s||s.version!==1||!Number.isInteger(s.revision)||s.revision<0||!finite(s.credits)||!finite(s.xp)||!Array.isArray(s.history)||s.history.length>100||!s.settings||!s.contracts)throw Error('存档格式错误')
 const settings=s.settings;if(!finite(settings.sensitivity,.2,3)||!finite(settings.scale,.5,1.5)||![30,60,120].includes(settings.fps)||!['low','medium','high','ultra'].includes(settings.quality)||!['easy','normal','hard'].includes(settings.difficulty)||typeof settings.shadows!=='boolean'||![settings.volume,settings.music,settings.effects,settings.ambient].every(v=>finite(v,0,1)))throw Error('设置格式错误')
 if(!finite(s.contracts.electronics)||!finite(s.contracts.kills)||!Array.isArray(s.contracts.claimed)||!s.contracts.claimed.every(x=>['tech','kills'].includes(x)))throw Error('任务格式错误')
 const recordIds=new Set<string>();for(const h of s.history){if(!h||typeof h.id!=='string'||recordIds.has(h.id)||typeof h.won!=='boolean'||typeof h.reason!=='string'||!finite(h.seconds,0,DURATION)||!finite(h.value)||!finite(h.kills,0,18)||typeof h.at!=='string')throw Error('战绩格式错误');recordIds.add(h.id)}
 const ids=new Set<string>();[s.stash,s.supplies,s.safe].forEach(g=>validateGrid(g,ids))
 const gear=(g:Equipment|null)=>{if(g&&(!WEAPONS[g.primary]||!WEAPONS[g.secondary]||!finite(g.armor,0,100)||!finite(g.helmet,0,100)||!Array.isArray(g.attachments)||new Set(g.attachments).size!==g.attachments.length||!g.attachments.every(x=>['optic','grip','suppressor','stock','mag'].includes(x))||!g.magazines||!Object.entries(g.magazines).every(([id,n])=>WEAPONS[id as WeaponId]&&Number.isInteger(n)&&finite(n,0,WEAPONS[id as WeaponId].mag+10))))throw Error('装备格式错误')};gear(s.loadout)
 if(s.active){const r=s.active;gear(r.gear);if(!r.id||!Number.isFinite(r.time)||r.time<0||r.time>DURATION||!Number.isFinite(r.hp)||r.hp<0||r.hp>100||![r.x,r.y,r.z,r.yaw,r.pitch].every(Number.isFinite)||Math.abs(r.x)>125||Math.abs(r.z)>125||r.y< -10||r.y>50||!Array.isArray(r.enemies)||r.enemies.length!==18)throw Error('行动格式错误');const raidIds=ids;[...carried(r),r.safe,...Object.values(r.containers),...r.enemies.map(e=>e.loot)].forEach(g=>validateGrid(g,raidIds));for(const e of r.enemies)if(!Number.isFinite(e.hp)||!Number.isFinite(e.x)||!Number.isFinite(e.z)||!WEAPONS[e.weapon])throw Error('敌人数据损坏')}
 if(s.active){const r=s.active;if(s.loadout||s.supplies.items.length||s.safe.items.length||recordIds.has(r.id)||!r.gear||!finite(r.stamina,0,100)||!finite(r.bleed,0,1)||!finite(r.pain,0,60)||![1,2,3].includes(r.slot)||!Number.isInteger(r.mode)||r.mode<0||r.mode>2||!finite(r.kills,0,18)||!finite(r.searched,0,1000)||typeof r.power!=='boolean'||typeof r.randomExit!=='boolean'||typeof r.paid!=='boolean'||!r.doors||!Object.values(r.doors).every(v=>typeof v==='boolean')||!Array.isArray(r.grenades)||r.grenades.length>10)throw Error('行动状态无效');for(const c of CONTAINERS)if(!r.containers[c.id])throw Error('物资容器缺失');for(const e of r.enemies)if(!Number.isInteger(e.id)||e.id<0||e.id>=18||r.enemies[e.id]!==e||!finite(e.hp,0,250)||!finite(e.armor,0,100)||!finite(e.ammo,0,50)||!finite(e.timer,0,20)||!finite(e.yaw,-10000,10000)||!Number.isInteger(e.target)||e.target<0||typeof e.searched!=='boolean'||typeof e.state!=='string'||e.memory&&(!finite(e.memory.x,-125,125)||!finite(e.memory.z,-125,125)))throw Error('敌人状态无效');for(const d of r.drops??[])if(!r.containers[d.id]||![d.x,d.y,d.z].every(Number.isFinite))throw Error('丢弃物状态无效')}
 if(s.active){const r=s.active;r.seed??=seedOf(r.id);for(const c of CONTAINERS){const g=r.containers[c.id];g.search??={opened:g.items.some(i=>i.revealed),progress:0,current:'',duration:0,kind:c.kind,seed:seedOf(r.id+c.id)}}for(const e of r.enemies)e.loot.search??={opened:false,progress:0,current:'',duration:0,kind:'enemy',seed:seedOf(r.id+e.id)}}
 return s
}
