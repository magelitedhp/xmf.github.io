import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Combine static surfaces below each animated joint, preserving animation pivots. */
export function batchModel(root:T.Object3D, clips:T.AnimationClip[],preserve:string[]=[]){
 const names=new Set([...preserve,...clips.flatMap(c=>c.tracks.map(t=>t.name.split('.')[0]))])
 root.updateMatrixWorld(true)
 const groups=new Map<string,{anchor:T.Object3D;material:T.Material;head:boolean;geometries:T.BufferGeometry[]}>(),meshes:T.Mesh[]=[]
 root.traverse(o=>{if(!(o instanceof T.Mesh)||o instanceof T.InstancedMesh||Array.isArray(o.material))return;let anchor:T.Object3D=o.parent??root;while(anchor!==root&&!names.has(anchor.name))anchor=anchor.parent??root
  const head=/head|helmet|face|goggle|nose/i.test(o.name),key=anchor.uuid+o.material.uuid+head
  let g=groups.get(key);if(!g){g={anchor,material:o.material,head,geometries:[]};groups.set(key,g)}
  const geometry=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();geometry.applyMatrix4(new T.Matrix4().copy(anchor.matrixWorld).invert().multiply(o.matrixWorld));g.geometries.push(geometry);meshes.push(o)
 })
 for(const o of meshes)o.removeFromParent()
 for(const g of groups.values()){const geometry=mergeGeometries(g.geometries);g.geometries.forEach(x=>x.dispose());if(!geometry)continue;const mesh=new T.Mesh(geometry,g.material);mesh.name=g.head?'head_surface':'body_surface';mesh.castShadow=mesh.receiveShadow=true;g.anchor.add(mesh)}
}
