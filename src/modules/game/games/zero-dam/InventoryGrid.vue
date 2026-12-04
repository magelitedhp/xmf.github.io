<template><section class="zd-grid-section"><header><h3>{{ grid.name }}</h3><span>{{ value({...grid,items:grid.items.filter(i=>i.revealed)}).toLocaleString() }} ₡</span></header><div ref="surface" class="zd-grid" :style="{ '--cols': grid.w, '--rows':grid.h }" @contextmenu.prevent>
  <i v-for="n in grid.w*grid.h" :key="n" class="zd-cell" />
  <div v-if="hover" class="zd-placement" :class="{invalid:!hover.valid}" :style="style(hover.item,hover.x,hover.y)" />
  <button v-for="i in grid.items" :key="i.uid" class="zd-item" :class="[i.revealed?`quality-${itemDef(i.def).tier}`:'unknown',{searching:search?.current===i.uid,revealing:search?.revealed===i.uid}]" :style="style(i,i.x,i.y)" draggable="false" :aria-label="i.revealed?`${itemDef(i.def).name}，${i.count} 件`:'尚未搜索的物品'" @pointerdown="start($event,i)" @dragstart.prevent @dblclick="i.revealed&&$emit('quick',grid.id,i.uid)" @click="choose(i)" @contextmenu.prevent="i.revealed&&$emit('select',grid.id,i.uid)"><template v-if="i.revealed"><ItemIcon :kind="itemDef(i.def).icon"/><b>{{ itemDef(i.def).name }}</b><small v-if="i.count>1">{{ i.count }}</small></template><template v-else><span class="zd-unknown" :class="{scanning:search?.current===i.uid}">{{ search?.current===i.uid?'⌕':'?' }}</span><b>{{ search?.current===i.uid?'正在检索':'未搜索' }}</b><progress v-if="search?.current===i.uid" :value="search.progress" max="1"/></template></button>
</div></section></template>
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { itemDef } from './config'
import { dimensions, fits, value, type Grid, type Stack } from './inventory'
import ItemIcon from './ItemIcon.vue'
const props=defineProps<{grid:Grid;search?:{current:string;progress:number;revealed:string}}>(),emit=defineEmits<{move:[from:string,to:string,id:string,x:number,y:number,rotated:boolean];quick:[from:string,id:string];select:[from:string,id:string];feedback:[kind:'pickup'|'rotate']}>()
const hover=ref<{item:Stack;x:number;y:number;valid:boolean}|null>(null)
const style=(i:Stack,x:number,y:number)=>{const d=dimensions(i);return{left:`${x/props.grid.w*100}%`,top:`${y/props.grid.h*100}%`,width:`${d.w/props.grid.w*100}%`,height:`${d.h/props.grid.h*100}%`}}
const surface=ref<HTMLElement>()
function start(e:PointerEvent,i:Stack){if(!i.revealed||e.button!==0)return;drag={from:props.grid.id,item:{...i},x:e.clientX,y:e.clientY,moving:false};last={x:e.clientX,y:e.clientY};emit('feedback','pickup')}
function over(e:{clientX:number;clientY:number}){if(!drag||!surface.value)return;last={x:e.clientX,y:e.clientY};if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5)drag.moving=true;const rect=surface.value.getBoundingClientRect();if(!drag.moving||e.clientX<rect.left||e.clientX>=rect.right||e.clientY<rect.top||e.clientY>=rect.bottom){hover.value=null;return}const x=Math.floor((e.clientX-rect.left)/rect.width*props.grid.w),y=Math.floor((e.clientY-rect.top)/rect.height*props.grid.h);hover.value={item:{...drag.item},x,y,valid:fits(props.grid,drag.item,x,y)}}
function drop(e:PointerEvent){over(e);if(drag?.moving&&hover.value)emit('move',drag.from,props.grid.id,drag.item.uid,hover.value.x,hover.value.y,drag.item.rotated);if(drag?.moving)suppressUntil=Date.now()+100;hover.value=null;setTimeout(()=>drag=null,0)}
function cancel(){drag=null;hover.value=null}
function choose(i:Stack){if(i.revealed&&Date.now()>suppressUntil)emit('select',props.grid.id,i.uid)}
function rotate(e:KeyboardEvent){if(e.code==='KeyR'&&drag&&!e.defaultPrevented){e.preventDefault();drag.item.rotated=!drag.item.rotated;emit('feedback','rotate');window.dispatchEvent(new CustomEvent('zd-drag-refresh'))}}
const refresh=()=>over({clientX:last.x,clientY:last.y})
onMounted(()=>{window.addEventListener('keydown',rotate);window.addEventListener('pointermove',over);window.addEventListener('pointerup',drop);window.addEventListener('pointercancel',cancel);window.addEventListener('zd-drag-refresh',refresh)})
onBeforeUnmount(()=>{if(drag?.from===props.grid.id)cancel();window.removeEventListener('keydown',rotate);window.removeEventListener('pointermove',over);window.removeEventListener('pointerup',drop);window.removeEventListener('pointercancel',cancel);window.removeEventListener('zd-drag-refresh',refresh)})
</script>
<script lang="ts">
let drag:{from:string;item:Stack;x:number;y:number;moving:boolean}|null=null
let suppressUntil=0,last={x:0,y:0}
</script>
