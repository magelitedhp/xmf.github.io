import { containerModel,type ContainerModel } from './container-model'
import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { Pathfinding } from 'three-pathfinding'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ASSETS, CONTAINERS, EXITS, POWER, SIZE, ZONES } from './config'
import { batchModel } from './optimize'

export interface Solid{x:number;y:number;z:number;w:number;h:number;d:number}
export class DamWorld{
 scene:T.Scene; physics:RAPIER.World; solids:Solid[]=[]; walls:T.Object3D[]=[]; doors=new Map<string,{pivot:T.Group;collider:RAPIER.Collider;x:number;z:number;open:boolean}>(); crates=new Map<string,T.Group>();crateModels=new Map<string,ContainerModel>();crateColliders=new Map<string,RAPIER.Collider>(); nav=new Pathfinding(); materials:T.Material[]=[]; textures:T.Texture[]=[]; water!:T.Mesh; generator!:T.Mesh
 constructor(scene:T.Scene,physics:RAPIER.World){this.scene=scene;this.physics=physics}
 async build(){
  const loader=new T.TextureLoader()
  const texture=async(name:string,repeat:number)=>{const t=await loader.loadAsync(ASSETS+name);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(repeat,repeat);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;this.textures.push(t);return t}
  // Local PBR textures are generated/downloaded by the reproducible asset build.
  const pbr=async(prefix:string,ext:string,repeat:number,color:number,metalness:number)=>{const [map,normalMap,arm]=await Promise.all(['color','normal','arm'].map(s=>texture(`${prefix}-${s}.${ext}`,repeat)));normalMap.colorSpace=arm.colorSpace=T.NoColorSpace;return new T.MeshStandardMaterial({color,map,normalMap,roughnessMap:arm,metalnessMap:arm,roughness:1,metalness,normalScale:new T.Vector2(.6,.6)})}
  const concrete=await pbr('concrete-photo','jpg',2,0xd3c9b8,0)
  const metal=await pbr('metal','png',1,0x9a9b8a,1)
  const soil=await pbr('ground-photo','jpg',35,0xb1a58b,0)
  const dark=new T.MeshStandardMaterial({color:0x303d37,map:metal.map,roughness:.7,metalness:.6})
  const wood=new T.MeshStandardMaterial({color:0x85745a,map:concrete.map,roughness:1})
  this.materials.push(concrete,metal,soil,dark,wood)
  const terrain=new T.PlaneGeometry(500,500,100,100);terrain.rotateX(-Math.PI/2)
  const pos=terrain.attributes.position
  for(let i=0;i<pos.count;i++){const x=pos.getX(i),z=pos.getZ(i),outside=Math.max(0,Math.max(Math.abs(x)-113,Math.abs(z)-113));pos.setY(i,outside>0?Math.sin(x*.035)*Math.cos(z*.03)*outside*.2+outside*.15:0)}terrain.computeVertexNormals()
  const ground=new T.Mesh(terrain,soil);ground.receiveShadow=true;this.scene.add(ground)
  this.physics.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(terrain.attributes.position.array),new Uint32Array(terrain.index!.array)))
  for(const s of [{x:-121,y:10,z:0,w:1,h:25,d:244},{x:121,y:10,z:0,w:1,h:25,d:244},{x:0,y:10,z:121,w:244,h:25,d:1},{x:0,y:10,z:-121,w:244,h:25,d:1}])this.collider(s)
  const roadMat=new T.MeshStandardMaterial({color:0x535652,map:concrete.map,roughness:1});this.materials.push(roadMat)
  this.box(0,.015,22,228,.03,11,roadMat,false);this.box(-25,.02,-10,11,.03,218,roadMat,false)
  const paint=new T.MeshStandardMaterial({color:0xd4c5a0,roughness:1});this.materials.push(paint)
  for(let x=-112;x<113;x+=12)this.box(x,.04,22,4,.01,.15,paint,false)
  for(const zone of ZONES)this.building(zone,concrete,metal,dark)
  // A curved buttressed dam closes the skyline, with spillways, gantries and a service deck.
  const damShape=new T.Shape();damShape.moveTo(-115,0);damShape.lineTo(115,0);damShape.lineTo(110,17);damShape.quadraticCurveTo(0,29,-110,17);damShape.closePath()
  const damGeo=new T.ExtrudeGeometry(damShape,{depth:10,bevelEnabled:true,bevelThickness:.35,bevelSize:.35,bevelSegments:2,steps:1});damGeo.translate(0,-2,-120)
  const dam=new T.Mesh(damGeo,concrete);dam.castShadow=dam.receiveShadow=true;this.scene.add(dam);this.walls.push(dam)
  this.collider({x:0,y:9,z:-116,w:230,h:24,d:8})
  for(let x=-100;x<=100;x+=20){this.box(x,10,-109,2.2,22,7,concrete);this.box(x+8,13,-108,10,15,.3,dark,false);for(let y=7;y<20;y+=2)this.box(x+8,y,-107.7,9,.2,.15,metal,false);this.pipe(new T.Vector3(x+8,5,-108),new T.Vector3(x+8,5,-100),2.5,metal)}
  this.box(0,24,-115,224,.4,11,metal,false);this.rail(0,25,-108,224,metal)
  this.water=new T.Mesh(new T.PlaneGeometry(220,18,32,8),new T.MeshStandardMaterial({color:0x517d78,roughness:.2,metalness:.55,transparent:true,opacity:.8}));this.water.rotation.x=-Math.PI/2;this.water.position.set(0,.03,-102);this.scene.add(this.water)
  this.sign('ZERO / 水利控制区',5,22,-108,23)
  // Industrial equipment, segmented silos, utility insulators, timber crates and transport props.
  for(const x of [-81,-70,-59]){this.cylinder(x,8,-60,4,16,concrete);this.cylinder(x,16,-60,4.1,.4,metal);for(let y=2;y<16;y+=3)this.ring(x,y,-60,4.03,metal);this.pipe(new T.Vector3(x,13,-60),new T.Vector3(x,13,-48),.4,metal)}
  for(let x=55;x<=78;x+=11)for(let z=32;z<=42;z+=10){this.box(x,1.5,z,5,3,4,dark);for(let dx=-1;dx<=1;dx++)for(let dy=0;dy<4;dy++)this.cylinder(x+dx*1.5,3.5+dy*.23,z,.28,.12,metal);this.pipe(new T.Vector3(x,4.5,z),new T.Vector3(x+8,5,z),.07,metal)}
  for(const [x,z]of [[-83,15],[-42,12],[55,60],[-80,-20],[9,-15]]){this.container(x,z,metal,dark);this.box(x+7,.65,z+4,2,1.3,2,wood)}
  for(const [x,z]of [[-76,38],[-52,46],[36,47]])this.sandbags(x,z,wood)
  this.truck(97,65,metal,dark);this.truck(-80,87,metal,dark)
  for(const c of CONTAINERS){const model=containerModel(c.kind,metal,dark);model.root.position.set(c.x,c.y,c.z);this.scene.add(model.root);this.crates.set(c.id,model.root);this.crateModels.set(c.id,model);const {w,h,d}=model.size;this.crateColliders.set(c.id,this.collider({x:c.x,y:c.y+h/2,z:c.z,w,h,d}))}
  this.generator=this.box(POWER.x,1,POWER.z,1.7,2,1.2,dark);this.box(POWER.x,1.4,POWER.z+.62,.6,.4,.04,paint,false);this.sign('供电开关',POWER.x,2.7,POWER.z+.7,2.6)
  for(const exit of EXITS){const ring=new T.Mesh(new T.RingGeometry(2.6,2.7,48),new T.MeshBasicMaterial({color:0x78d6b6,transparent:true,opacity:.7,side:T.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.set(exit.x,.05,exit.z);this.scene.add(ring);this.sign(exit.name,exit.x,2.5,exit.z-2,4);this.pipe(new T.Vector3(exit.x-2,0,exit.z-2),new T.Vector3(exit.x-2,3,exit.z-2),.05,metal)}
  this.vegetation(wood,dark)
  // Only merge static scene geometry; doors remain independent animated groups.
  const staticRoot=new T.Group();this.scene.add(staticRoot)
  const doors=new Set([...this.doors.values()].map(d=>d.pivot))
  for(const o of [...this.scene.children])if(o!==staticRoot&&o!==this.water&&!doors.has(o as T.Group)&&![...this.crates.values()].includes(o as T.Group)&&(o instanceof T.Mesh||o instanceof T.Group))staticRoot.add(o)
  batchModel(staticRoot,[])
  this.makeNav();this.physics.step()
 }
 collider(s:Solid){this.solids.push(s);return this.physics.createCollider(RAPIER.ColliderDesc.cuboid(s.w/2,s.h/2,s.d/2).setTranslation(s.x,s.y,s.z))}
 box(x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material,solid=true,parent:T.Object3D=this.scene){const mesh=new T.Mesh(new RoundedBoxGeometry(w,h,d,1,Math.min(.07,w/8,h/8,d/8)),mat);mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);if(solid){this.collider({x,y,z,w,h,d});this.walls.push(mesh)}return mesh}
 cylinder(x:number,y:number,z:number,r:number,h:number,mat:T.Material){const m=new T.Mesh(new T.CylinderGeometry(r,r,h,24),mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;this.scene.add(m);return m}
 ring(x:number,y:number,z:number,r:number,mat:T.Material){const m=new T.Mesh(new T.TorusGeometry(r,.09,6,24),mat);m.rotation.x=Math.PI/2;m.position.set(x,y,z);this.scene.add(m)}
 pipe(a:T.Vector3,b:T.Vector3,r:number,mat:T.Material){const m=new T.Mesh(new T.CylinderGeometry(r,r,a.distanceTo(b),10),mat);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize());m.castShadow=true;this.scene.add(m)}
 rail(x:number,y:number,z:number,length:number,mat:T.Material){for(let dx=-length/2;dx<=length/2;dx+=3)this.pipe(new T.Vector3(x+dx,y-1,z),new T.Vector3(x+dx,y+.2,z),.035,mat);for(const dy of [-.5,.15])this.pipe(new T.Vector3(x-length/2,y+dy,z),new T.Vector3(x+length/2,y+dy,z),.035,mat)}
 sign(text:string,x:number,y:number,z:number,width:number){const c=document.createElement('canvas');c.width=1024;c.height=192;const ctx=c.getContext('2d')!;ctx.fillStyle='#27332e';ctx.fillRect(0,0,1024,192);ctx.fillStyle='#d2cfb9';ctx.font='bold 74px sans-serif';ctx.textAlign='center';ctx.fillText(text,512,124);ctx.strokeStyle='#b49b56';ctx.lineWidth=6;ctx.strokeRect(10,10,1004,172);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;this.textures.push(tex);const m=new T.Mesh(new T.PlaneGeometry(width,width*192/1024),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));m.position.set(x,y,z);this.scene.add(m)}
 building(b:typeof ZONES[number],concrete:T.Material,metal:T.Material,dark:T.Material){const h=b.id==='admin'?7.6:5.5;const {x,z,w,d}=b
  this.box(x,.08,z,w,.16,d,concrete)
  // Window openings are real gaps, with frames and low sills rather than painted rectangles.
  for(const side of [-1,1]){const xx=x+side*w/2;this.box(xx,1,z,.45,2,d,concrete);this.box(xx,h-.6,z,.45,1.2,d,concrete);for(let dz=-d/2;dz<=d/2;dz+=4)this.box(xx,h/2,z+dz,.55,h,.5,concrete);for(let dz=-d/2+2;dz<d/2;dz+=4){this.box(xx,2.1,z+dz,.62,.1,3.6,metal,false);this.box(xx,3.8,z+dz,.62,.1,3.6,metal,false)}}
  for(const side of [-1,1]){this.box(x-w/4-1, h/2,z+side*d/2,w/2-2,h,.5,concrete);this.box(x+w/4+1,h/2,z+side*d/2,w/2-2,h,.5,concrete);this.box(x,h-1,z+side*d/2,4,2,.5,concrete)}
  this.box(x,h+.15,z,w+1,.3,d+1,concrete);
  // Service corridor, side offices and roof equipment give each shell usable depth.
  if(b.id==='admin'||b.id==='visitor')for(const side of [-1,1]){this.box(x+side*5,1.5,z-4,.25,3,8,concrete);this.box(x+side*5,1.5,z+7,.25,3,4,concrete);this.box(x+side*9,1.4,z-7,5,2.8,.2,concrete);for(let n=0;n<3;n++)this.box(x+side*8,.48,z+n*1.3,1.6,.8,.55,dark);}
  this.box(x+w/3,h+.7,z-d/3,3,1.1,2,metal,false);for(let n=0;n<8;n++)this.box(x+w/3-1.3+n*.35,h+.7,z-d/3+1.02,.1,.8,.05,dark,false);for(let dx=-w/2;dx<w/2;dx+=4)this.box(x+dx,h+.4,z,.2,.3,d+1,metal,false)
  this.sign(b.name,x,4.3,z+d/2+.3,8)
  for(const side of [-1,1]){this.box(x+side*w/2,.28,z,.6,.5,d+.3,dark,false);this.pipe(new T.Vector3(x+side*(w/2-.7),.2,z+d/2+.4),new T.Vector3(x+side*(w/2-.7),h,z+d/2+.4),.065,metal)}
  const doorId=b.id,pivot=new T.Group();pivot.position.set(x-1.5,0,z+d/2);this.scene.add(pivot);this.box(1.5,1.5,0,3,3,.18,metal,false,pivot);for(let y=.5;y<2.6;y+=.35)this.box(1.5,y,.1,2.7,.045,.025,dark,false,pivot);this.box(2.7,1.5,.16,.08,.35,.1,dark,false,pivot)
  const collider=this.physics.createCollider(RAPIER.ColliderDesc.cuboid(1.5,1.5,.12).setTranslation(x,1.5,z+d/2));this.doors.set(doorId,{pivot,collider,x,z:z+d/2,open:false})
  for(const dx of [-8,7]){this.box(x+dx,.75,z-3,3,1.5,1,metal);this.box(x+dx,1.6,z-3,3.2,.12,1.2,dark,false);for(let dy=.3;dy<1.5;dy+=.4)this.box(x+dx,dy,z-2.45,2.8,.06,.04,dark,false);this.box(x+dx,2,z-3.2,1,.6,.1,dark,false)}
  if(b.id==='admin'){
   this.box(x+3,3.5,z,w-6,.22,d-.5,concrete);this.box(x-w/2+3,3.5,z-5,6,.22,d-10,concrete)
   for(let n=0;n<18;n++)this.box(x-w/2+2.5,.1+n*.2,z+d/2-1-n*.55,4,.2, .6,concrete)
   this.rail(x,4.5,z+d/2-2,w-6,metal)
  }
  this.box(x,h-.3,z,3,.1,.3,metal,false)
  this.box(x,h-.37,z,2.8,.025,.18,new T.MeshStandardMaterial({color:0xf0dbb4,emissive:0xf0dbb4,emissiveIntensity:2}),false)
 }
 setContainer(id:string,progress:number,instant=false){const m=this.crateModels.get(id);if(!m)return;m.target=progress;if(instant)m.progress=progress}
 surfaceAt(point:T.Vector3,normal=new T.Vector3(0,0,1)){const ray=new T.Raycaster(point.clone().addScaledVector(normal,.1),normal.clone().negate(),0,.25),hit=ray.intersectObjects(this.scene.children,true)[0],material=(hit?.object as T.Mesh)?.material as T.MeshStandardMaterial|undefined;return material?.metalness&&material.metalness>.3?'metal':material?.color?.getHex()===0x85745a?'wood':'stone'}
 setDoor(id:string,open:boolean){const d=this.doors.get(id);if(!d)return;d.open=open;d.collider.setEnabled(!open)}
 container(x:number,z:number,mat:T.Material,dark:T.Material){this.box(x,1.4,z,5,2.8,9,mat);for(let dz=-4.3;dz<4.5;dz+=.45)for(const side of [-1,1])this.box(x+side*2.52,1.4,z+dz,.06,2.5,.12,dark,false);this.sign('HYDRO / 07',x,1.8,z+4.55,3)}
 sandbags(x:number,z:number,mat:T.Material){for(let row=0;row<3;row++)for(let n=0;n<7;n++){const m=new T.Mesh(new T.SphereGeometry(1,10,6),mat);m.scale.set(.65,.18,.34);m.position.set(x+n*1.15+(row%2)*.3,row*.3+.2,z);m.castShadow=true;this.scene.add(m)}this.collider({x:x+3.5,y:.48,z,w:8,h:.96,d:.7})}
 truck(x:number,z:number,metal:T.Material,dark:T.Material){this.box(x,1.3,z,2.7,1,6.4,dark);this.box(x,2.3,z+1.8,2.8,2,2.4,metal);this.box(x,3.3,z-1.5,2.8,2.4,3.8,metal);for(const dx of [-1.5,1.5])for(const dz of [-2,2]){const wheel=new T.Mesh(new T.TorusGeometry(.55,.2,10,20),dark);wheel.rotation.y=Math.PI/2;wheel.position.set(x+dx,.7,z+dz);this.scene.add(wheel)}this.box(x,2.6,z+3.03,2.3,.9,.03,new T.MeshStandardMaterial({color:0x263b3a,metalness:.8,roughness:.2}),false);for(const dx of [-.9,.9])this.box(x+dx,1.6,z+3.08,.5,.25,.05,metal,false)}
 vegetation(wood:T.Material,dark:T.Material){
  const rockMat=new T.MeshStandardMaterial({color:0x989285,map:(wood as T.MeshStandardMaterial).map,roughness:1});this.materials.push(rockMat)
  let seed=97;const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296)
  const rockGeo=new T.IcosahedronGeometry(1,2);const p=rockGeo.attributes.position;for(let i=0;i<p.count;i++){const k=.8+rand()*.4;p.setXYZ(i,p.getX(i)*k,p.getY(i)*k,p.getZ(i)*k)}rockGeo.computeVertexNormals();const rocks=new T.InstancedMesh(rockGeo,rockMat,80);const dummy=new T.Object3D()
  for(let i=0;i<80;i++){const angle=rand()*Math.PI*2,r=117+rand()*60;dummy.position.set(Math.cos(angle)*r,0,Math.sin(angle)*r);dummy.scale.set(2+rand()*5,1+rand()*5,2+rand()*4);dummy.rotation.set(rand(),rand()*6,rand());dummy.updateMatrix();rocks.setMatrixAt(i,dummy.matrix)}rocks.castShadow=true;this.scene.add(rocks)
  const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d')!
  ctx.strokeStyle='#635d3b';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(128,256);ctx.lineTo(120,25);ctx.stroke()
  for(let i=0;i<170;i++){const x=28+rand()*200,y=15+rand()*225;ctx.fillStyle=['#728052','#8d965f','#55643d','#a2a46c'][i%4];ctx.beginPath();ctx.ellipse(x,y,5+rand()*9,2+rand()*4,rand()*6,0,Math.PI*2);ctx.fill()}
  const leaves=new T.CanvasTexture(c);leaves.colorSpace=T.SRGBColorSpace;this.textures.push(leaves)
  const leafMat=new T.MeshStandardMaterial({color:0xa6b183,roughness:1,map:leaves,alphaTest:.5,side:T.DoubleSide});this.materials.push(leafMat)
  const trees=new T.Group();this.scene.add(trees)
  for(let i=0;i<60;i++){const x=(i%2?-1:1)*(95+rand()*60),z=-90+rand()*200;if(Math.abs(x)<113&&Math.abs(z)<100&&ZONES.some(b=>Math.abs(x-b.x)<22&&Math.abs(z-b.z)<22))continue;const trunk=new T.Mesh(new T.CylinderGeometry(.12,.32,7+rand()*3,8),wood);trunk.position.set(x,3.5,z);trunk.castShadow=true;trees.add(trunk);if(Math.abs(x)<119&&Math.abs(z)<119)this.collider({x,y:3.5,z,w:.6,h:7,d:.6});for(let n=0;n<15;n++){const crown=new T.Mesh(new T.PlaneGeometry(3+rand()*2,3+rand()*2),leafMat);crown.position.set(x+(rand()-.5)*4,5+rand()*5,z+(rand()-.5)*4);crown.rotation.set(rand()*.8,rand()*Math.PI*2,rand()*.4);crown.castShadow=true;trees.add(crown)}}
 }
 makeNav(){const gs:T.BufferGeometry[]=[];const blocked=(x:number,z:number)=>this.solids.some(s=>s.y-s.h/2<1.6&&s.y+s.h/2>.3&&Math.abs(x-s.x)<s.w/2+.55&&Math.abs(z-s.z)<s.d/2+.55)
  for(let x=-116;x<116;x+=2)for(let z=-116;z<116;z+=2){if(blocked(x+1,z+1))continue;const g=new T.PlaneGeometry(2,2);g.rotateX(-Math.PI/2);g.translate(x+1,0,z+1);gs.push(g)}const geometry=mergeGeometries(gs);this.nav.setZoneData('dam',Pathfinding.createZone(geometry,.01));gs.forEach(g=>g.dispose());geometry.dispose()
 }
 path(a:{x:number;z:number},b:{x:number;z:number}){const start=new T.Vector3(a.x,0,a.z);const group=this.nav.getGroup('dam',start);if(group===null)return[];for(const [dx,dz]of [[0,0],[0,1.5],[1.5,0],[-1.5,0],[0,-1.5],[2,2],[-2,2]]){const result=this.nav.findPath(start,new T.Vector3(b.x+dx,0,b.z+dz),'dam',group);if(result?.length)return result}return[]}
 update(dt:number,time:number){for(const m of this.crateModels.values()){m.progress=T.MathUtils.damp(m.progress,m.target,12,dt);m.dial.rotation.z=Math.min(1,m.progress/.55)*Math.PI*2;m.lid.rotation[m.axis]=T.MathUtils.smoothstep(m.progress,.5,1)*m.angle}for(const d of this.doors.values())d.pivot.rotation.y=T.MathUtils.damp(d.pivot.rotation.y,d.open?-Math.PI/2:0,9,dt);(this.water.material as T.Material).opacity=.7+Math.sin(time*.4)*.05}
}
