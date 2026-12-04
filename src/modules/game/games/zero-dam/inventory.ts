import { LOOT_PROFILES,type ContainerKind } from './loot-config'
import { itemDef } from './config'
export interface Stack { uid:string; def:string; count:number; x:number; y:number; rotated:boolean; revealed:boolean; durability?:number; ammo?:number }
export interface Grid { id:string; name:string; w:number; h:number; items:Stack[]; search?:{opened:boolean;progress:number;current:string;duration:number;kind:ContainerKind;seed:number} }
let counter=0
export const uid=()=>`${Date.now().toString(36)}-${(++counter).toString(36)}-${Math.random().toString(36).slice(2,8)}`
export const makeItem=(def:string,count=1):Stack=>({uid:uid(),def,count,x:0,y:0,rotated:false,revealed:true})
export const grid=(id:string,name:string,w:number,h:number):Grid=>({id,name,w,h,items:[]})
export const dimensions=(i:Stack)=>{const d=itemDef(i.def);return i.rotated?{w:d.h,h:d.w}:{w:d.w,h:d.h}}
export const value=(g:Grid)=>g.items.reduce((n,i)=>n+itemDef(i.def).value*i.count,0)
export const weight=(g:Grid)=>g.items.reduce((n,i)=>n+itemDef(i.def).weight*i.count,0)
export function fits(g:Grid,i:Stack,x:number,y:number,ignore=i.uid){
  const d=dimensions(i)
  return Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x+d.w<=g.w&&y+d.h<=g.h&&!g.items.some(o=>{const a=dimensions(o);return o.uid!==ignore&&x<o.x+a.w&&x+d.w>o.x&&y<o.y+a.h&&y+d.h>o.y})
}
export function slot(g:Grid,i:Stack){for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)if(fits(g,i,x,y))return{x,y};return null}
export function insert(g:Grid,i:Stack){if(g.items.some(o=>o.uid===i.uid))return false;const p=slot(g,i);if(!p)return false;g.items.push({...i,...p});return true}
export function transfer(from:Grid,to:Grid,id:string,x?:number,y?:number,rotate?:boolean){
  if(from!==to&&to.items.some(i=>i.uid===id))return false
  const index=from.items.findIndex(i=>i.uid===id), original=from.items[index]
  if(!original||!original.revealed)return false
  const item={...original,rotated:rotate??original.rotated}
  if(x!==undefined&&y!==undefined){
    const target=to.items.find(o=>o.uid!==id&&o.x===x&&o.y===y&&o.def===item.def)
    if(target&&target.revealed&&itemDef(item.def).stack>target.count){const n=Math.min(item.count,itemDef(item.def).stack-target.count);target.count+=n;original.count-=n;if(!original.count)from.items.splice(index,1);return true}
    if(!fits(to,item,x,y))return false
    from.items.splice(index,1);to.items.push({...item,x,y});return true
  }
  const p=slot(to,item);if(!p)return false
  from.items.splice(index,1);to.items.push({...item,...p});return true
}
export function organize(g:Grid){const copy={...g,items:[] as Stack[]};for(const i of [...g.items].sort((a,b)=>{const da=dimensions(a),db=dimensions(b);return db.w*db.h-da.w*da.h}))if(!insert(copy,i))return false;g.items=copy.items;return true}
export function split(g:Grid,id:string){const i=g.items.find(i=>i.uid===id);if(!i||!i.revealed||i.count<2)return false;const copy={...i,uid:uid(),count:Math.floor(i.count/2)};if(!insert(g,copy))return false;i.count-=copy.count;return true}
export function consume(grids:Grid[],def:string,count:number){const total=grids.reduce((n,g)=>n+g.items.filter(i=>i.def===def).reduce((n,i)=>n+i.count,0),0);if(total<count)return false;let left=count;for(const g of grids)for(const i of [...g.items])if(i.def===def&&left){const n=Math.min(left,i.count);left-=n;i.count-=n;if(!i.count)g.items.splice(g.items.indexOf(i),1)}return true}
export function validateGrid(g:Grid,ids:Set<string>){if(!g||typeof g.id!=='string'||typeof g.name!=='string'||!Number.isInteger(g.w)||!Number.isInteger(g.h)||g.w<1||g.w>12||g.h<1||g.h>30||!Array.isArray(g.items)||g.items.length>360)throw Error('容器格式错误');if(g.search&&(!LOOT_PROFILES[g.search.kind]||typeof g.search.opened!=='boolean'||!Number.isInteger(g.search.seed)||!Number.isFinite(g.search.progress)||g.search.progress<0||g.search.progress>20||!Number.isFinite(g.search.duration)||g.search.duration<0||g.search.duration>20||typeof g.search.current!=='string'))throw Error('搜索进度无效');for(const i of g.items){const d=itemDef(i.def);if(typeof i.uid!=='string'||!i.uid||ids.has(i.uid)||!Number.isInteger(i.count)||i.count<1||i.count>d.stack||typeof i.revealed!=='boolean'||typeof i.rotated!=='boolean'||!fits(g,i,i.x,i.y)||i.durability!==undefined&&(!Number.isFinite(i.durability)||i.durability<0||i.durability>100)||i.ammo!==undefined&&(!Number.isInteger(i.ammo)||i.ammo<0||i.ammo>42))throw Error('物品重复或位置无效');ids.add(i.uid)}}
