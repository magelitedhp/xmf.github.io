export type ContainerKind='large-safe'|'small-safe'|'aviation'|'server'|'computer'|'premium'|'weapon'|'medical'|'ammo'|'tool'|'suitcase'|'pocket'|'field'|'enemy'|'special'
export type Difficulty='easy'|'normal'|'hard'
export interface LootEntry {id:string;weight:number}
export interface ContainerProfile {name:string;w:number;h:number;min:number;max:number;quality:number[];pool:LootEntry[];open:number;search:number;model:'safe-large'|'safe-small'|'server'|'computer'|'case'|'cabinet'|'bag'|'pocket'}
const entries=(s:string):LootEntry[]=>s.split(' ').map(part=>{const [id,w]=part.split(':');return{id,weight:Number(w??1)}})
const valuables=entries('medal:5 brooch:4 coin:4 porcelain:2 jewels:4 watch:4 gold-bar:2 diamond:8 tank:1')
const electronics=entries('wire:6 router:3 ram:4 battery:3 radio:3 cpu:3 chip:4 drive:3 gpu:2 lens:2 server-unit:1 data-cube:8 radar:1')
const medicine=entries('gauze:5 med:5 bandage:5 pain:3 oximeter:4 surgical:3 analyzer:2 medical-core:1')
const industrial=entries('pipe:3 wire:4 tools:4 battery:2 motor:3 bearing:4 pump:2 core:6 turbine:1')
const personal=entries('food:5 cloth:3 desk-set:1 compass:4 field-kit:1 camera:4 files:2 binoculars:2 antique:2 artwork:1')
const cards=entries('empty-card:5 brass-key:4 key:4 access-card:3 archive-card:2 master-seal:1')
const weapons=entries('cleaning:4 ammo-556:3 ammo-9mm:3 weapon-ar:3 weapon-smg:4 weapon-pistol:5 weapon-shotgun:3 weapon-dmr:1 optic:5 grip:5 suppressor:3 stock:4 mag:4 vest:2 helmet:3 scope-kit:3 weapon-sniper:2 lens:1 weapon-plan:1')
const ammunition=entries('ammo-parts:4 ammo-556:4 ammo-9mm:5 ammo-762:2 ammo-12g:2 ballistics:3 powder-kit:2 ammo-analyzer:1 ammo-prototype:1')
const normal=[35,35,22,7,.9,.1],premium=[20,30,30,16,3.7,.3]
const profile=(name:string,w:number,h:number,min:number,max:number,quality:number[],pool:LootEntry[],open:number,search:number,model:ContainerProfile['model']):ContainerProfile=>({name,w,h,min,max,quality,pool,open,search,model})
/** Probabilities are per item roll at normal difficulty / risk 1, not per container. */
export const LOOT_PROFILES:Record<ContainerKind,ContainerProfile>={
 'large-safe':profile('大型保险柜',8,6,4,7,[5,10,24,43,16.5,1.5],valuables,2.8,1.12,'safe-large'),
 'small-safe':profile('小型保险箱',4,3,2,4,[8,12,28,38,13,1],valuables.filter(i=>i.id!=='tank'),1.8,.96,'safe-small'),
 aviation:profile('航空箱',8,5,3,6,[10,20,34,27,8,1],[...electronics,...industrial,...weapons],1.25,1.08,'case'),
 server:profile('服务器',6,5,3,5,[10,22,35,26,6.3,.7],electronics,1.6,1.06,'server'),
 computer:profile('电脑机箱',4,4,2,4,premium,electronics,1.2,.9,'computer'),
 premium:profile('高级储物箱',6,5,3,5,premium,[...personal,...valuables],1.3,1,'case'),
 weapon:profile('武器箱',8,4,2,4,[16,30,36,14,3.6,.4],weapons,1.1,1.04,'case'),
 medical:profile('医疗箱',5,4,3,5,[30,35,23,10,1.8,.2],medicine,.8,.86,'case'),
 ammo:profile('弹药箱',5,3,3,5,[25,48,19,6,1.8,.2],ammunition,.85,.86,'case'),
 tool:profile('工具柜',6,5,3,5,[30,34,24,10,1.8,.2],industrial,1.2,1,'cabinet'),
 suitcase:profile('行李箱',5,4,2,4,normal,[...personal,...valuables.filter(i=>!['tank','diamond'].includes(i.id))],.85,.94,'bag'),
 pocket:profile('衣服口袋',3,3,1,3,[40,32,20,6.9,1,.1],cards,.55,.75,'pocket'),
 field:profile('野外物资箱',6,5,3,5,normal,[...personal,...industrial],1,1,'case'),
 enemy:profile('战术装备包',8,6,1,3,[20,32,30,14,3.6,.4],[...personal,...cards,...weapons],.6,.88,'bag'),
 special:profile('封存研究柜',8,6,4,6,[8,17,30,32,12,1],[...electronics,...industrial,...medicine],2.1,1.15,'cabinet'),
}
export const DIFFICULTY_WEIGHTS:Record<Difficulty,number[]>={easy:[1.15,1.08,1,.88,.75,.65],normal:[1,1,1,1,1,1],hard:[.8,.9,1,1.12,1.28,1.4]}
export const SEARCH_RANGES=[[.4,.8],[.6,1],[.8,1.4],[1.2,2],[1.6,2.8],[2.2,3.8]] as const
