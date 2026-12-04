import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { LOOT_PROFILES,type ContainerKind } from './loot-config'
import { batchModel } from './optimize'
export interface ContainerModel {root:T.Group;lid:T.Group;dial:T.Group;axis:'x'|'y';angle:number;progress:number;target:number;size:{w:number;h:number;d:number}}
export function containerModel(kind:ContainerKind,metal:T.MeshStandardMaterial,dark:T.Material):ContainerModel{
 const profile=LOOT_PROFILES[kind],model=profile.model,large=model==='safe-large',safe=large||model==='safe-small',tall=large||model==='server'||model==='cabinet'
 const w=large?1.18:safe?.88:model==='server'?.85:model==='computer'?.48:model==='pocket'?.65:kind==='weapon'?1.9:1.3,h=large?1.95:safe?.58:model==='server'?2.1:model==='cabinet'?1.5:model==='computer'?.72:model==='pocket'?.8:.6,d=safe?.64:model==='server'?.85:.65
 const root=new T.Group(),lid=new T.Group(),dial=new T.Group();lid.name='lid';dial.name='dial';root.add(lid);lid.add(dial)
 const paint=metal.clone();paint.color.set(safe?0x5c6661:kind==='medical'?0xc1c4ae:model==='server'?0x434e50:0x707862);paint.metalness=safe?.75:.5;paint.roughness=.65
 const trim=metal.clone();trim.color.set(0xb1b8ad);trim.roughness=.35
 const box=(parent:T.Object3D,x:number,y:number,z:number,a:number,b:number,c:number,mat:T.Material)=>{const m=new T.Mesh(new RoundedBoxGeometry(a,b,c,1,Math.min(.025,a/6,b/6,c/6)),mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);return m}
 const cylinder=(parent:T.Object3D,x:number,y:number,z:number,r:number,depth:number,mat:T.Material)=>{const m=new T.Mesh(new T.CylinderGeometry(r,r,depth,16),mat);m.rotation.x=Math.PI/2;m.position.set(x,y,z);parent.add(m);return m}
 // Separate shell plates and a recessed interior remain visible after opening.
 box(root,0,.04,0,w,.08,d,dark);box(root,0,h-.03,0,w,.06,d,paint)
 for(const side of [-1,1])box(root,side*(w/2-.035),h/2,0,.07,h,d,paint)
 box(root,0,h/2,-d/2+.03,w,h,.06,paint)
 const sideDoor=tall||safe||model==='computer';lid.position.set(sideDoor?-w/2:0,sideDoor?0:h,sideDoor?d/2:-d/2)
 box(lid,sideDoor?w/2:0,sideDoor?h/2:0,sideDoor?0:d/2,sideDoor?w-.08:w+.025,sideDoor?h-.08:.09,sideDoor?.09:d+.025,paint)
 if(sideDoor){
  box(lid,w/2,h/2,.055,w-.19,h-.2,.025,dark)
  if(safe){
   box(lid,w/2,h/2,.074,w-.27,h-.28,.025,paint)
   dial.position.set(w*.61,h*.57,.1);cylinder(dial,0,0,0,.085,.04,trim)
   for(let n=0;n<3;n++){const handle=box(dial,0,.08,.04,.025,.2,.025,dark);handle.rotation.z=n*Math.PI*2/3}
   box(lid,w*.32,h*.65,.12,.16,.13,.04,dark)
   for(let n=0;n<6;n++)box(lid,w*.29+(n%3)*.035,h*.68-Math.floor(n/3)*.04,.145,.018,.018,.008,trim)
   for(const y of [.18,h-.18]){cylinder(root,-w/2,y,d/2,.045,.14,trim);cylinder(lid,w-.11,y,-.06,.035,.1,trim)}
   if(large)for(const y of [.65,1.25])box(root,0,y,0,w-.13,.035,d-.08,trim)
  }else{
   for(let n=0;n<(model==='server'?8:4);n++){const y=.16+n*(h-.3)/(model==='server'?8:4);box(lid,w/2,y,.08,w-.23,.055,.025,trim);cylinder(lid,.17,y,.105,.012,.012,new T.MeshBasicMaterial({color:0x87bd9b}))}
   box(lid,w*.85,h*.55,.11,.03,.22,.04,dark)
  }
 }else{
  for(const x of [-w*.36,w*.36]){box(root,x,h*.65,d/2+.035,.11,.21,.06,trim);box(lid,x,0,d*.7,.14,.035,.2,dark)}
  box(root,0,h*.52,d/2+.06,.28,.07,.07,dark)
  for(const side of [-1,1])for(const z of [-d*.43,d*.43])box(root,side*w*.48,h/2,z,.05,h,.06,trim)
  if(model==='bag'||model==='pocket')for(const x of [-w*.25,w*.25])box(root,x,h/2,d/2+.05,.09,h*.85,.03,dark)
 }
 if(kind==='medical'){box(lid,0,.065,d/2,.3,.012,.08,trim);box(lid,0,.067,d/2,.08,.012,.3,trim)}
 batchModel(root,[],['lid','dial'])
 return{root,lid,dial,axis:sideDoor?'y':'x',angle:sideDoor?-Math.PI*.63:-Math.PI*.6,progress:0,target:0,size:{w,h,d}}
}
