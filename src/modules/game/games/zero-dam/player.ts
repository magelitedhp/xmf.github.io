import R from '@dimforge/rapier3d-compat'
import * as T from 'three'
import type { Raid } from './state'
export class Player{
 body:R.RigidBody; collider:R.Collider; controller:R.KinematicCharacterController; height=1.8; stance:'站立'|'蹲伏'|'趴下'='站立'; velocity=new T.Vector3(); vertical=0; grounded=false; bob=0; lean=0; sprint=false
 constructor(readonly world:R.World){this.body=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0,1,0));this.collider=world.createCollider(R.ColliderDesc.capsule(.58,.32),this.body);this.controller=world.createCharacterController(.025);this.controller.enableAutostep(.32,.25,false);this.controller.enableSnapToGround(.25);this.controller.setMaxSlopeClimbAngle(Math.PI/3);this.controller.setMinSlopeSlideAngle(Math.PI/3.2)}
 place(r:Raid){this.height=1.8;this.stance='站立';this.collider.setShape(new R.Capsule(.58,.32));this.body.setTranslation({x:r.x,y:r.y+.9,z:r.z},true);this.vertical=0;this.velocity.set(0,0,0);this.world.step()}
 setStance(stance:typeof this.stance){const h=stance==='站立'?1.8:stance==='蹲伏'?1.15:.7,p=this.body.translation(),feet=p.y-this.height/2;const shape=new R.Capsule(Math.max(.03,h/2-.32),.32);let hit=false;if(h>this.height)this.world.intersectionsWithShape({x:p.x,y:feet+h/2+.04,z:p.z},{x:0,y:0,z:0,w:1},shape,()=>{hit=true;return false},undefined,undefined,this.collider,this.body);if(hit)return;this.collider.setShape(shape);this.body.setTranslation({x:p.x,y:feet+h/2,z:p.z},true);this.height=h;this.stance=stance}
 jump(){if(this.grounded&&this.stance!=='趴下'){this.vertical=5.9;this.grounded=false;this.controller.disableSnapToGround();this.controller.enableAutostep(1.05,.35,false)}}
 update(dt:number,r:Raid,keys:Set<string>,aim:boolean,load:number,touch:{x:number;y:number}){
  const forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))-touch.y,side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))+touch.x
  const moving=Math.hypot(side,forward)>.01;this.sprint=moving&&keys.has('ShiftLeft')&&r.stamina>2&&!aim&&this.stance==='站立';r.stamina=T.MathUtils.clamp(r.stamina+dt*(this.sprint?-19:12),0,100)
  const speed=(this.sprint?7.2:this.stance==='趴下'?1.1:this.stance==='蹲伏'?2.1:aim?2.5:4.3)*Math.max(.45,1-Math.max(0,load-18)/55)*(r.hp<35&&r.pain<=0?.7:1)
  const target=new T.Vector3(-Math.sin(r.yaw)*forward+Math.cos(r.yaw)*side,0,-Math.cos(r.yaw)*forward-Math.sin(r.yaw)*side);if(target.length()>1)target.normalize();target.multiplyScalar(speed);this.velocity.lerp(target,1-Math.exp(-dt*12))
  this.vertical=Math.max(-18,this.vertical-18*dt)
  this.controller.computeColliderMovement(this.collider,{x:this.velocity.x*dt,y:this.vertical*dt,z:this.velocity.z*dt});const movement=this.controller.computedMovement(),p=this.body.translation();this.body.setNextKinematicTranslation({x:p.x+movement.x,y:p.y+movement.y,z:p.z+movement.z});this.world.timestep=dt;this.world.step();this.grounded=this.controller.computedGrounded();if(this.grounded){this.vertical=0;this.controller.enableSnapToGround(.25);this.controller.enableAutostep(.32,.25,false)}
  const next=this.body.translation();r.x=next.x;r.y=next.y-this.height/2;r.z=next.z;if(moving&&this.grounded)this.bob+=dt*(this.sprint?12:8)
  const desired=(Number(keys.has('KeyE'))-Number(keys.has('KeyQ')))*.22,origin=new T.Vector3(r.x,r.y+this.height-.12,r.z),direction=new T.Vector3(Math.cos(r.yaw),0,-Math.sin(r.yaw)).multiplyScalar(Math.sign(desired));const hit=this.world.castRay(new R.Ray(origin,direction),.65,true,undefined,undefined,this.collider,this.body);this.lean=T.MathUtils.damp(this.lean,hit?0:desired,12,dt)
 }
 camera(camera:T.PerspectiveCamera,r:Raid,recoil:number){camera.position.set(r.x+Math.cos(r.yaw)*this.lean,r.y+this.height-.12+Math.sin(this.bob*2)*.018,r.z-Math.sin(r.yaw)*this.lean);camera.rotation.set(r.pitch+recoil,r.yaw,-this.lean*.3,'YXZ')}
}
