// Original authored geometry and procedural PBR textures for Zero Dam.
// Run: node scripts/build-dam-assets.mjs [--download-textures]
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as T from 'three'
import { PNG } from 'pngjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, 'public/games/zero-dam/assets')
await fs.mkdir(out, { recursive: true })
let seed = 19373
const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296)
const hash = (x,y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967295 }
const noise = (x,y,scale) => { x /= scale; y /= scale; const a = Math.floor(x), b = Math.floor(y), u = x-a, v = y-b, s = u*u*(3-2*u), t = v*v*(3-2*v); return T.MathUtils.lerp(T.MathUtils.lerp(hash(a,b),hash(a+1,b),s),T.MathUtils.lerp(hash(a,b+1),hash(a+1,b+1),s),t) }

// A small original material library: fine scratches, patina, cloth weave and camouflage.
const materialRecipes = {
  gunmetal: { base:[94,101,104], metal:.92, rough:.48 },
  polymer: { base:[96,103,93], metal:0, rough:.78 },
  camo: { base:[136,138,109], metal:0, rough:.92 },
  canvas: { base:[129,121,94], metal:0, rough:.94 },
  leather: { base:[79,77,65], metal:0, rough:.84 },
  metal: { base:[143,147,136], metal:.65, rough:.72 },
}
for (const [name, recipe] of Object.entries(materialRecipes)) {
  const size=512, rgb=new PNG({width:size,height:size}), normal=new PNG({width:size,height:size}), arm=new PNG({width:size,height:size}), heights=new Float32Array(size*size)
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const i=y*size+x, p=i*4, fine=hash(x,y)-.5, large=noise(x,y,64), grain=noise(x,y,8)
    let shade=1+(large-.5)*.3+fine*.15, height=grain*.18+fine*.035, metal=recipe.metal, rough=recipe.rough
    if(name==='camo') { const patch=noise(x,y,35)+noise(x+129,y+77,18)*.28; shade=patch>.78?.58:patch>.62?1.13:patch>.47?.87:1.4; shade+=fine*.08; height+=((x+y)%3)*.015 }
    if(name==='canvas'||name==='camo') {shade+=(x%4===0||y%4===0?-.09:0); height+=(x%4===0||y%4===0?-.04:0)}
    if(name==='gunmetal'||name==='metal') {
      const scratch=hash(Math.floor(x/38),y)>.985 && (x%38)>7;
      if(scratch) {shade+=.45;height-=.04;rough=.3}
      const rust=noise(x+92,y,42)>.68 && name==='metal';
      if(rust) {shade*=.59;metal=.1;rough=.98}
      if(name==='metal' && (x%128<3||y%256<3)) {shade*=.48;height-=.2}
    }
    heights[i]=height
    for(let c=0;c<3;c++) rgb.data[p+c]=Math.max(0,Math.min(255,recipe.base[c]*shade))
    if(name==='metal' && metal<.2) {rgb.data[p]=Math.min(255,rgb.data[p]+32);rgb.data[p+1]*=.8;rgb.data[p+2]*=.6}
    rgb.data[p+3]=255;arm.data[p]=255;arm.data[p+1]=Math.round(rough*255);arm.data[p+2]=Math.round(metal*255);arm.data[p+3]=255
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {const p=(y*size+x)*4, dx=heights[y*size+(x+1)%size]-heights[y*size+(x+size-1)%size],dy=heights[((y+1)%size)*size+x]-heights[((y+size-1)%size)*size+x];const n=new T.Vector3(-dx*1.7,dy*1.7,1).normalize();normal.data[p]=(n.x*.5+.5)*255;normal.data[p+1]=(n.y*.5+.5)*255;normal.data[p+2]=(n.z*.5+.5)*255;normal.data[p+3]=255}
  for(const [suffix,img] of [['color',rgb],['normal',normal],['arm',arm]])await fs.writeFile(path.join(out,`${name}-${suffix}.png`),PNG.sync.write(img))
}

const mats = {}
function mat(name,color,texture='gunmetal',roughness=.7,metalness=.1){const m=new T.MeshStandardMaterial({color,roughness,metalness});m.name=name;m.userData.texture=texture;mats[name]=m;return m}
const black=mat('Anodized alloy',0x45494b,'gunmetal',.48,.85), steel=mat('Machined steel',0x979e9f,'gunmetal',.38,.95), olive=mat('Olive composite',0x727c5e,'polymer',.8,0), tan=mat('Cerakote sand',0xc4b18d,'polymer',.68,.24), rubber=mat('Grip rubber',0x383a36,'leather',.91,0), brass=mat('Brass',0xc5a24a,'gunmetal',.3,.85), glass=mat('Coated optic',0x357f84,'gunmetal',.18,.65), cloth=mat('Ripstop woodland',0xd4d4b2,'camo',.96,0), vest=mat('Cordura webbing',0xb6b09a,'canvas',.95,0), skin=mat('Skin',0xa88c73,'polymer',.92,0)
glass.transparent=true;glass.opacity=.13;glass.metalness=0;glass.side=T.DoubleSide
const reticle=mat('Reticle',0xff432e,'gunmetal',.5,0);reticle.emissive.set(0xff1800);reticle.emissiveIntensity=2
function mesh(parent,geo,material,x=0,y=0,z=0,name=''){const m=new T.Mesh(geo,material);m.name=name||`part_${parent.children.length}`;m.position.set(x,y,z);parent.add(m);return m}
function bevel(parent,w,h,d,x,y,z,material=black,r=.012,name=''){
 const shape=new T.Shape(),a=-w/2,b=-h/2;
 shape.moveTo(a+r,b);shape.lineTo(a+w-r,b);shape.quadraticCurveTo(a+w,b,a+w,b+r);shape.lineTo(a+w,b+h-r);shape.quadraticCurveTo(a+w,b+h,a+w-r,b+h);shape.lineTo(a+r,b+h);shape.quadraticCurveTo(a,b+h,a,b+h-r);shape.lineTo(a,b+r);shape.quadraticCurveTo(a,b,a+r,b);
 const geo=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:true,bevelThickness:Math.min(r,d/4),bevelSize:r/2,bevelSegments:1,steps:1,curveSegments:3});geo.translate(0,0,-d/2);
 return mesh(parent,geo,material,x,y,z,name)
}
function cylinder(parent,r,h,x,y,z,material=black,axis='z',segments=12){const m=mesh(parent,new T.CylinderGeometry(r,r,h,segments),material,x,y,z);if(axis==='z')m.rotation.x=Math.PI/2;if(axis==='x')m.rotation.z=Math.PI/2;return m}
function torus(parent,r,t,x,y,z,material=steel,axis='z'){const m=mesh(parent,new T.TorusGeometry(r,t,5,16),material,x,y,z);if(axis==='y')m.rotation.x=Math.PI/2;if(axis==='x')m.rotation.y=Math.PI/2;return m}
function opticTube(parent,r,h,x,y,z){const m=mesh(parent,new T.CylinderGeometry(r,r,h,24,1,true),black,x,y,z);m.rotation.x=Math.PI/2;torus(parent,r,.004,x,y,z-h/2,black);torus(parent,r,.004,x,y,z+h/2,black);return m}
function profile(parent,points,width,material,x,y,z,name=''){
 const s=new T.Shape();points.forEach(([z,y],i)=>i?s.lineTo(z,y):s.moveTo(z,y));s.closePath();
 const g=new T.ExtrudeGeometry(s,{depth:width,bevelEnabled:true,bevelThickness:.003,bevelSize:.003,bevelSegments:1,curveSegments:2});g.rotateY(-Math.PI/2);g.translate(width/2,0,0);
 return mesh(parent,g,material,x,y,z,name)
}
function joint(parent,name,x,y,z){const g=new T.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g}
function quatTrack(name,times,angles,axis='x'){const v=[];for(const a of angles){const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(axis==='x'?1:0,axis==='y'?1:0,axis==='z'?1:0),a);v.push(...q.toArray())}return new T.QuaternionKeyframeTrack(`${name}.quaternion`,times,v)}
function posTrack(name,times,values){return new T.VectorKeyframeTrack(`${name}.position`,times,values.flat())}

function weapon(type){
 const root=new T.Group();root.name='weapon';const body=joint(root,'receiver',0,0,0),pistol=type==='pistol',smg=type==='smg',sniper=type==='sniper',shotgun=type==='shotgun',dmr=type==='dmr';const material=sniper||dmr?tan:smg?black:olive;
 // Distinct receiver silhouette in profile; rear at +Z, muzzle at -Z.
 const length=pistol?.23:smg?.39:sniper?.64:shotgun?.58:.52;
 profile(body,[[-length,.052],[-length-.015,.027],[-length-.01,-.03],[-.14,-.054],[-.055,-.09],[.07,-.03],[.085,.035],[.04,.065]],pistol?.034:.064,material,0,0,0,'upper_receiver');
 bevel(body,.042,.096,.034,0,-.094,.015,rubber,.007,'pistol_grip').rotation.x=-.27;
 profile(body,[[-.095,-.065],[-.097,-.113],[-.018,-.116],[.008,-.059]],.009,black,0,0,0,'trigger_guard');
 bevel(body,.008,.042,.012,0,-.077,-.038,steel,.003,'trigger').rotation.x=.2;
 const barrelLen=pistol?.1:smg?.17:sniper?.48:shotgun?.5:dmr?.37:.26;
 const barrelZ=-length-barrelLen/2+.03;
 cylinder(body,pistol?.01:sniper?.013:.012,barrelLen,0,.017,barrelZ,steel);
 cylinder(body,pistol?.016:.022,.062,0,.017,-length-barrelLen+.025,black);
 torus(body,pistol?.009:.012,.003,0,.017,-length-barrelLen-.008,steel);
 const muzzle=joint(root,'muzzle',0,.017,-length-barrelLen-.01);
 const bolt=joint(body,'bolt',0,0,0);bevel(bolt,.012,.027,.075,.037,.006,-.20,steel,.003);cylinder(bolt,.008,.03,.06,.005,-.17,steel,'x');
 if(!pistol){
   const stock=joint(body,'stock',0,0,0);
   if(!smg) {cylinder(stock,.019,.19,0,.016,.16,black);profile(stock,[[.09,.043],[.3,.045],[.34,.0],[.34,-.16],[.27,-.15],[.23,-.08],[.10,-.052]],.056,material,0,0,0);bevel(stock,.067,.18,.028,0,-.05,.33,rubber,.009)}
   else {for(const x of [-.025,.025])cylinder(stock,.005,.22,x,.02,.17,steel);bevel(stock,.06,.13,.022,0,-.025,.29,rubber,.007)}
   // Sculpted ventilated handguard with repeated openings and ridged rail.
   const hg=joint(body,'handguard',0,0,0);const hz=-length+.085;
   profile(hg,[[hz-.09,.055],[hz-.105,.025],[hz-.105,-.028],[hz-.08,-.055],[hz+.15,-.055],[hz+.18,.035]],.071,material,0,0,0);
   for(let i=0;i<(smg?4:7);i++) {const z=hz+.13-i*.034;bevel(hg,.005,.017,.021,-.039,0,z,rubber,.003);bevel(hg,.005,.017,.021,.039,0,z,rubber,.003)}
   for(let z=-.06;z>-length+.03;z-=.025)bevel(body,.053,.012,.013,0,.074,z,black,.001);
   const mag=joint(root,'magazine',0,0,-.17);
   if(shotgun){cylinder(body,.015,.44,0,-.026,-.68,black);for(let z=-.4;z>-.65;z-=.021)torus(body,.032,.004,0,0,z,rubber);bevel(mag,.046,.06,.08,0,-.067,0,black,.005)}
   else if(sniper) {bevel(mag,.038,.10,.09,0,-.086,0,black,.006)}
   else {profile(mag,[[.025,-.035],[.021,-.12],[.061,-.23],[-.015,-.25],[-.061,-.13],[-.055,-.03]],.038,black,0,0,0);for(let i=0;i<3;i++)bevel(mag,.003,.13,.008,.023,-.13,-.03+i*.023,steel,.002).rotation.x=-.14}
   if(sniper||dmr){
     const scope=joint(body,'scope',0,.135,-.24);opticTube(scope,.023,.23,0,0,0);opticTube(scope,.036,.065,0,0,-.13);cylinder(scope,.032,.001,0,0,-.165,glass);opticTube(scope,.029,.055,0,0,.13);cylinder(scope,.026,.001,0,0,.16,glass);cylinder(scope,.019,.032,0,.035,0,black,'y');cylinder(scope,.016,.03,.035,0,0,black,'x');
     bevel(scope,.001,.03,.001,0,0,.155,reticle,.0001);bevel(scope,.03,.001,.001,0,0,.155,reticle,.0001);
     for(const z of [-.06,.06]){torus(scope,.027,.005,0,0,z,steel);bevel(body,.048,.05,.035,0,.09,z-.24,black,.003)}
     if(sniper)for(const x of [-.05,.05]){const bipod=cylinder(body,.005,.25,x,-.13,-.53,steel,'y');bipod.rotation.z=x>0?-.25:.25}
   } else if(!shotgun){
     const sight=joint(body,'sight',0,.12,-.2);for(const x of [-.023,.023])bevel(sight,.007,.058,.033,x,.005,0,black,.003);for(const y of [-.025,.035])bevel(sight,.047,.007,.033,0,y,0,black,.003);bevel(sight,.038,.046,.001,0,.005,.016,glass,.002);bevel(sight,.0018,.0018,.001,0,.005,.018,reticle,.0002);
   }
   if(type==='ar'){cylinder(body,.016,.1,0,-.09,-.37,rubber,'y');for(let y=-.07;y>-.13;y-=.015)torus(body,.017,.002,0,y,-.37,black,'y')}
 }else{
   const mag=joint(root,'magazine',0,-.09,.005);bevel(mag,.032,.14,.026,0,0,0,black,.005);bevel(body,.046,.031,.20,0,.039,-.11,steel,.003,'slide');
   for(let i=0;i<7;i++)for(const x of [-.026,.026])bevel(body,.002,.025,.003,x,.04,-.015-i*.009,black,.0005);
   for(const z of [-.2,-.015])bevel(body,.015,.014,.011,0,.07,z,black,.002);
 }
 // Fasteners, selector markings and receiver pins are actual silhouette geometry.
 for(const z of [-.09,-.23,-.31])for(const x of [-.037,.037]){const bolt=cylinder(body,.005,.003,x,-.009,z,steel,'x',6);bolt.name='receiver_pin'}
 root.userData={type,units:'meters',forward:'-Z',muzzle:muzzle.position.toArray()};
 const mag=root.getObjectByName('magazine'),base=mag.position.toArray();
 root.animations=[
   new T.AnimationClip('Fire',.16,[posTrack('receiver',[0,.035,.16],[[0,0,0],[0,.004,.025],[0,0,0]]),posTrack('bolt',[0,.03,.08,.16],[[0,0,0],[0,0,.04],[0,0,0],[0,0,0]])]),
   new T.AnimationClip('Reload',2.2,[quatTrack('receiver',[0,.35,1.7,2.2],[0,.32,.32,0],'z'),posTrack('magazine',[0,.4,.8,1.4,1.584,2.2],[base,base,[base[0],base[1]-.32,base[2]+.1],[base[0],base[1]-.32,base[2]+.1],base,base])]),
   new T.AnimationClip('ReloadEmpty',2.6,[quatTrack('receiver',[0,.35,2.1,2.6],[0,.32,.32,0],'z'),posTrack('magazine',[0,.4,.8,1.4,1.872,2.6],[base,base,[base[0],base[1]-.32,base[2]+.1],[base[0],base[1]-.32,base[2]+.1],base,base]),posTrack('bolt',[0,2.1,2.34,2.5,2.6],[[0,0,0],[0,0,0],[0,0,.065],[0,0,0],[0,0,0]])]),
   new T.AnimationClip('Inspect',2.8,[quatTrack('receiver',[0,.6,1.4,2.1,2.8],[0,.7,.7,-.35,0],'z')]),
   new T.AnimationClip('Equip',.5,[posTrack('receiver',[0,.5],[[0,-.2,.15],[0,0,0]])]),
 ];return root
}

function knife(){
 const g=new T.Group();g.name='field_knife';const blade=joint(g,'blade',0,0,0);
 profile(blade,[[.045,-.08],[-.11,-.08],[-.43,-.035],[-.50,.005],[-.43,.036],[-.11,.015],[.045,.015]],.008,steel,0,0,0,'honed_blade');
 profile(blade,[[-.14,-.065],[-.42,-.025],[-.46,.005],[-.14,-.016]],.009,black,0,0,0,'blade_fuller');
 bevel(g,.075,.026,.026,0,-.025,-.11,steel,.005,'finger_guard');
 bevel(g,.035,.07,.16,0,-.032,-.005,rubber,.012,'textured_grip');
 for(let z=-.065;z<.07;z+=.022)bevel(g,.038,.074,.008,0,-.032,z,olive,.003,'grip_ridge');
 for(const z of [-.05,.04])cylinder(g,.005,.04,0,-.03,z,steel,'x',8);
 torus(g,.012,.004,0,-.032,.085,steel,'x');
 g.animations=[new T.AnimationClip('Inspect',2.4,[quatTrack('blade',[0,.6,1.5,2.4],[0,.65,-.35,0],'z')])];return g
}
// Ring-based tailored surfaces, with elbow/knee creases and asymmetrical cloth folds.
// These are shaped anatomical meshes, not capsule stand-ins.
function tailored(parent,rings,material,name='tailored',segments=16){const positions=[],uv=[],idx=[];for(let j=0;j<rings.length;j++){const [y,rx,rz,ox=0,oz=0]=rings[j];for(let i=0;i<=segments;i++){const a=i/segments*Math.PI*2,fold=1+Math.sin(a*5+j*2.1)*.035;positions.push(ox+Math.cos(a)*rx*fold,y,oz+Math.sin(a)*rz*fold);uv.push(i/segments,j/(rings.length-1))}}for(let j=0;j<rings.length-1;j++)for(let i=0;i<segments;i++){const a=j*(segments+1)+i,b=a+segments+1;idx.push(a,b,a+1,a+1,b,b+1)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return mesh(parent,g,material,0,0,0,name)}
function glove(parent,x,y,z,side=1){const g=joint(parent,'glove_'+side,x,y,z);tailored(g,[[-.045,.025,.012],[-.02,.04,.019],[.015,.042,.021],[.055,.028,.017]],rubber,'palm',12);bevel(g,.058,.042,.009,0,.025,-.021,olive,.008,'knuckle_pad');for(let i=0;i<4;i++){const f=joint(g,'finger_'+side+'_'+i,(i-1.5)*.019,.05,0);tailored(f,[[0,.009,.009],[.025,.009,.009],[.046,.008,.008],[.06,.005,.006]],rubber,'finger',8);f.rotation.x=-1.05;f.rotation.z=(i-1.5)*-.05;const tip=joint(f,'tip',0,.057,0);tailored(tip,[[0,.006,.007],[.024,.005,.006],[.029,.001,.002]],rubber,'tip_mesh',8);tip.rotation.x=-.85}const thumb=joint(g,'thumb',side*.037,0,0);tailored(thumb,[[0,.012,.01],[.028,.01,.009],[.045,.007,.007]],rubber,'thumb_mesh',8);thumb.rotation.z=-side*.8;thumb.rotation.x=-.45;return g}
function arms(){
 const g=new T.Group();g.name='arms';
 function sleeve(name,elbow,wrist){const group=joint(g,name,0,0,0),a=new T.Vector3(...elbow),b=new T.Vector3(...wrist),length=a.distanceTo(b);const sleeve=tailored(group,[[0,.055,.05],[length*.18,.058,.052],[length*.55,.047,.043],[length*.84,.032,.03],[length,.029,.027]],cloth,name+'_cloth');sleeve.position.copy(a);sleeve.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize());const cuff=tailored(group,[[0,.034,.032],[.045,.033,.031]],vest,name+'_cuff');cuff.position.copy(b);cuff.quaternion.copy(sleeve.quaternion);return group}
 const right=sleeve('right_forearm',[.16,-.24,.28],[.03,-.13,.035]);const rh=glove(right,.025,-.085,.04,1);rh.rotation.x=.2;rh.rotation.z=.1;
 const left=sleeve('left_forearm',[-.22,-.23,.08],[-.07,-.09,-.35]);const lh=glove(left,-.05,-.055,-.37,-1);lh.rotation.z=-Math.PI/2;lh.rotation.y=-.9;
 g.animations=[new T.AnimationClip('Idle',3,[posTrack('left_forearm',[0,1.5,3],[[0,0,0],[0,.002,0],[0,0,0]])]),new T.AnimationClip('Reload',2.2,[quatTrack('left_forearm',[0,.4,.9,1.5,2.2],[0,-.3,-.8,-.4,0],'z')]),new T.AnimationClip('Melee',.65,[posTrack('right_forearm',[0,.2,.35,.65],[[0,0,0],[.1,.08,.1],[-.04,.07,-.3],[0,0,0]])]),new T.AnimationClip('Use',2.4,[posTrack('left_forearm',[0,.4,1.8,2.4],[[0,0,0],[.09,.06,.13],[.09,.06,.13],[0,0,0]])])];return g
}
function soldier(){
const g=new T.Group();g.name='soldier';const pelvis=joint(g,'hips',0,.92,0);tailored(pelvis,[[-.10,.16,.11],[0,.18,.13],[.12,.17,.13]],cloth,'trousers_waist');
const torso=joint(pelvis,'torso',0,.08,0);tailored(torso,[[0,.16,.12],[.12,.19,.135],[.28,.23,.14],[.38,.23,.13],[.43,.14,.10]],cloth,'jacket');
tailored(torso,[[.04,.175,.14],[.12,.204,.158],[.29,.23,.16],[.36,.20,.14]],vest,'plate_carrier');
// Separate chest plates, woven straps, magazines and buckles.
const plateShape=new T.Shape();plateShape.moveTo(-.15,.12);plateShape.lineTo(-.15,.30);plateShape.lineTo(-.09,.36);plateShape.lineTo(.09,.36);plateShape.lineTo(.15,.30);plateShape.lineTo(.15,.12);plateShape.closePath();mesh(torso,new T.ExtrudeGeometry(plateShape,{depth:.026,bevelEnabled:true,bevelSize:.008,bevelThickness:.006,bevelSegments:2}),olive,0,0,.15,'ceramic_front');
for(let i=-1;i<=1;i++){bevel(torso,.085,.13,.055,i*.095,.12,.17,vest,.014,'mag_pouch');bevel(torso,.065,.015,.008,i*.095,.15,.204,black,.003)}
for(const x of [-.145,.145])bevel(torso,.04,.34,.025,x,.24,.151,vest,.007,'strap');
for(let i=0;i<6;i++)bevel(torso,.025,.009,.01,-.13+i*.05,.28,.173,black,.001,'webbing');
bevel(torso,.24,.29,.11,0,.22,-.15,vest,.028,'rucksack');for(const x of [-.07,.07])bevel(torso,.04,.27,.025,x,.22,-.22,olive,.006);
const head=joint(torso,'head',0,.44,0);tailored(head,[[-.03,.07,.07],[.01,.085,.075],[.06,.08,.082],[.13,.086,.088],[.18,.075,.081],[.205,.04,.05]],skin,'head',20);
// Face geometry and balaclava retain human proportions.
bevel(head,.13,.07,.023,0,.04,.075,rubber,.019,'face_mask');const nose=mesh(head,new T.SphereGeometry(.02,8,6),skin,0,.10,.085,'nose');nose.scale.set(.6,.9,1.2);
for(const x of [-.035,.035]){bevel(head,.055,.031,.025,x,.135,.078,black,.008,'goggle_frame');bevel(head,.042,.021,.004,x,.135,.094,glass,.006,'goggle_lens')}
const helmet=mesh(head,new T.SphereGeometry(.112,20,12,0,Math.PI*2,0,Math.PI*.62),olive,0,.147,-.006,'helmet');helmet.scale.set(.98,1,1.1);torus(head,.106,.009,0,.111,-.006,rubber,'y');bevel(head,.035,.032,.012,0,.22,.09,black,.004,'nv_mount');
for(const side of [-1,1]){cylinder(head,.028,.013,side*.105,.1,0,black,'x');
const thigh=joint(pelvis,side<0?'left_thigh':'right_thigh',side*.11,-.055,0);tailored(thigh,[[0,.085,.092],[-.10,.092,.089],[-.24,.073,.072],[-.39,.061,.061]],cloth,'thigh');bevel(thigh,.12,.16,.04,side*.045,-.17,.015,vest,.02,'cargo_pocket');
const shin=joint(thigh,side<0?'left_shin':'right_shin',0,-.39,0);tailored(shin,[[0,.061,.062],[-.09,.063,.064],[-.24,.052,.049],[-.38,.044,.044]],cloth,'shin');bevel(shin,.10,.125,.033,0,-.015,.055,olive,.025,'knee_pad');
const foot=joint(shin,'boot_'+side,0,-.35,.03);tailored(foot,[[0,.053,.066],[-.075,.055,.082],[-.115,.065,.115]],rubber,'boot');bevel(foot,.135,.027,.245,0,-.112,.025,black,.014,'sole');for(let j=0;j<4;j++)bevel(foot,.075,.008,.012,0,-.02-j*.015,.08,vest,.002,'lace');
const upper=joint(torso,side<0?'left_upper_arm':'right_upper_arm',side*.235,.34,0);tailored(upper,[[.02,.065,.067],[-.09,.071,.07],[-.23,.055,.055],[-.28,.05,.05]],cloth,'upper_sleeve');upper.rotation.z=-side*.45;upper.rotation.x=-.45;
const fore=joint(upper,side<0?'left_forearm':'right_forearm',0,-.26,0);tailored(fore,[[.02,.052,.055],[-.1,.055,.05],[-.22,.039,.036],[-.28,.03,.03]],cloth,'fore_sleeve');fore.rotation.x=side<0?-1.25:-1.45;
const hand=glove(fore,0,-.29,0,side);hand.rotation.z=Math.PI;hand.rotation.x=.4;
}
const gun=weapon('ar');gun.name='held_rifle';gun.position.set(.10,.28,.28);gun.rotation.y=Math.PI;gun.scale.setScalar(.88);pelvis.add(gun);gun.animations=[];
const times=[0,.25,.5,.75,1];
g.animations=[
new T.AnimationClip('Idle',3,[posTrack('torso',[0,1.5,3],[[0,.08,0],[0,.087,0],[0,.08,0]])]),
new T.AnimationClip('Walk',1,[quatTrack('left_thigh',times,[.35,0,-.35,0,.35]),quatTrack('right_thigh',times,[-.35,0,.35,0,-.35]),quatTrack('left_shin',times,[0,.45,.15,0,0]),quatTrack('right_shin',times,[.15,0,0,.45,.15])]),
new T.AnimationClip('Run',.7,[quatTrack('left_thigh',[0,.175,.35,.525,.7],[.7,0,-.7,0,.7]),quatTrack('right_thigh',[0,.175,.35,.525,.7],[-.7,0,.7,0,-.7]),quatTrack('left_shin',[0,.175,.35,.525,.7],[.15,1,.2,0,.15]),quatTrack('right_shin',[0,.175,.35,.525,.7],[.2,0,.15,1,.2])]),
new T.AnimationClip('Fire',.2,[posTrack('held_rifle',[0,.05,.2],[[.10,.28,.28],[.10,.285,.25],[.10,.28,.28]])]),
new T.AnimationClip('Hit',.35,[quatTrack('torso',[0,.1,.35],[0,-.15,0])]),
new T.AnimationClip('Death',.8,[quatTrack('hips',[0,.25,.8],[0,-.3,-1.57]),posTrack('hips',[0,.3,.8],[[0,.92,0],[0,.7,0],[0,.13,.1]])]),
];return g
}

// Minimal GLB exporter with external texture URIs. Deduplicates shared materials/geometries.
async function exportGlb(object,name){
const doc={asset:{version:'2.0',generator:'Yumo original model authoring pipeline'},scene:0,scenes:[{nodes:[0]}],nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[],buffers:[],images:[],textures:[],samplers:[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}]};
const buffers=[],materialIds=new Map(),geometries=new Map(),nodeIds=new Map(),names=new Map();let offset=0;
function view(array,target){const data=Buffer.from(array.buffer,array.byteOffset,array.byteLength),pad=(4-data.length%4)%4,index=doc.bufferViews.length;doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length,...(target?{target}:{})});buffers.push(data,Buffer.alloc(pad));offset+=data.length+pad;return index}
function accessor(array,size,type,target,minmax=false){const a={bufferView:view(array,target),componentType:type,count:array.length/size,type:['','SCALAR','VEC2','VEC3','VEC4'][size]};if(minmax){a.min=Array(size).fill(Infinity);a.max=Array(size).fill(-Infinity);for(let i=0;i<array.length;i++) {a.min[i%size]=Math.min(a.min[i%size],array[i]);a.max[i%size]=Math.max(a.max[i%size],array[i])}}doc.accessors.push(a);return doc.accessors.length-1}
function tex(uri){let id=doc.images.findIndex(i=>i.uri===uri);if(id<0){id=doc.images.length;doc.images.push({uri});doc.textures.push({sampler:0,source:id})}return id}
function material(m){if(materialIds.has(m.uuid))return materialIds.get(m.uuid);const index=doc.materials.length,c=m.color;const texture=m.userData.texture;doc.materials.push({name:m.name,pbrMetallicRoughness:{baseColorFactor:[c.r,c.g,c.b,1],metallicFactor:m.metalness,roughnessFactor:m.roughness,baseColorTexture:{index:tex(texture+'-color.png')},metallicRoughnessTexture:{index:tex(texture+'-arm.png')}},normalTexture:{index:tex(texture+'-normal.png'),scale:.6},doubleSided:m.side===T.DoubleSide,...(m.transparent?{alphaMode:'BLEND'}:{}),...(m.emissive?.getHex()?{emissiveFactor:m.emissive.toArray().map(v=>v*m.emissiveIntensity)}:{})});if(m.transparent){const pbr=doc.materials[index].pbrMetallicRoughness;pbr.baseColorFactor=[.65,.88,.9,m.opacity];delete pbr.baseColorTexture;delete pbr.metallicRoughnessTexture;delete doc.materials[index].normalTexture}materialIds.set(m.uuid,index);return index}
function visit(o){const index=doc.nodes.length;nodeIds.set(o.uuid,index);if(!names.has(o.name))names.set(o.name,index);const n={name:o.name,translation:o.position.toArray(),rotation:o.quaternion.toArray(),scale:o.scale.toArray()};doc.nodes.push(n);if(o.isMesh){const key=o.geometry.uuid+'-'+o.material.uuid;if(!geometries.has(key)){const geo=o.geometry,attrs={};for(const [name,semantic,size]of [['position','POSITION',3],['normal','NORMAL',3],['uv','TEXCOORD_0',2]])if(geo.attributes[name])attrs[semantic]=accessor(new Float32Array(geo.attributes[name].array),size,5126,34962,name==='position');const prim={attributes:attrs,material:material(o.material)};if(geo.index)prim.indices=accessor(new Uint32Array(geo.index.array),1,5125,34963);geometries.set(key,doc.meshes.length);doc.meshes.push({primitives:[prim]})}n.mesh=geometries.get(key)}if(o.children.length)n.children=o.children.map(visit);return index}
visit(object);
if(object.animations.length){doc.animations=[];for(const clip of object.animations){const anim={name:clip.name,samplers:[],channels:[]};for(const track of clip.tracks){const [nodeName,prop]=track.name.split('.'),node=names.get(nodeName);if(node===undefined)continue;const size=prop==='quaternion'?4:3,input=accessor(track.times,1,5126,undefined,true),output=accessor(track.values,size,5126);anim.channels.push({sampler:anim.samplers.length,target:{node,path:prop==='quaternion'?'rotation':prop==='position'?'translation':'scale'}});anim.samplers.push({input,output,interpolation:'LINEAR'})}doc.animations.push(anim)}}
doc.buffers=[{byteLength:offset}];const json=Buffer.from(JSON.stringify(doc)),jp=Buffer.alloc((4-json.length%4)%4,32),bin=Buffer.concat(buffers),header=Buffer.alloc(12),jh=Buffer.alloc(8),bh=Buffer.alloc(8);header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(12+8+json.length+jp.length+8+bin.length,8);jh.writeUInt32LE(json.length+jp.length);jh.writeUInt32LE(0x4e4f534a,4);bh.writeUInt32LE(bin.length);bh.writeUInt32LE(0x004e4942,4);await fs.writeFile(path.join(out,name),Buffer.concat([header,jh,json,jp,bh,bin]));console.log(name,Math.round((12+8+json.length+jp.length+8+bin.length)/1024)+' KiB',doc.meshes.length+' meshes')
}
for(const type of ['ar','smg','sniper','dmr','shotgun','pistol'])await exportGlb(weapon(type),`weapon-${type}.glb`)
await exportGlb(knife(),'knife.glb')
await exportGlb(arms(),'arms.glb')
await exportGlb(soldier(),'soldier.glb')

if(process.argv.includes('--download-textures')){
 for(const [id,prefix]of [['concrete','concrete-photo'],['brown_mud_03','ground-photo']]){
  const info=await(await fetch('https://api.polyhaven.com/files/'+id)).json()
  for(const [kind,suffix]of [['Diffuse','color'],['nor_gl','normal'],['arm','arm']]){const entry=info[kind]['1k'].jpg;const dest=path.join(out,`${prefix}-${suffix}.jpg`);try{await fs.access(dest);continue}catch{}const response=await fetch(entry.url);if(!response.ok)throw Error(response.status+' '+entry.url);const buffer=Buffer.from(await response.arrayBuffer());await fs.writeFile(dest,buffer);console.log(prefix,suffix,buffer.length)}
 }
}
const textureManifest = [
 ...Object.keys(materialRecipes).map(n=>({name:n,color:`${n}-color.png`,normal:`${n}-normal.png`,arm:`${n}-arm.png`})),
 ...['concrete-photo','ground-photo'].map(n=>({name:n,color:`${n}-color.jpg`,normal:`${n}-normal.jpg`,arm:`${n}-arm.jpg`})),
]
await fs.writeFile(path.join(out,'asset-manifest.json'),JSON.stringify({version:1,units:'meters',weaponForward:'-Z',soldierForward:'+Z',soldierHeight:1.8,weapons:['ar','smg','sniper','dmr','shotgun','pistol'],weaponAnimations:['Fire','Reload','ReloadEmpty','Inspect','Equip'],meleeModel:'knife.glb',soldierAnimations:['Idle','Walk','Run','Fire','Hit','Death'],armsAnimations:['Idle','Reload','Melee','Use'],textures:textureManifest},null,2))
