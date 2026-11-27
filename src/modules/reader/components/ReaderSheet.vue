<template>
  <dialog ref="dialog" class="reader-sheet" :aria-label="title" @cancel.prevent="close" @click="backdrop" @close="closed">
    <div class="reader-sheet-handle" aria-hidden="true" />
    <header class="reader-sheet-header"><h2>{{ title }}</h2><button class="reader-icon-button" aria-label="关闭面板" @click="close"><ReaderIcon name="close" /></button></header>
    <div class="reader-sheet-body"><slot /></div>
  </dialog>
</template>
<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import ReaderIcon from './ReaderIcon.vue'
const props = defineProps<{ open: boolean; title: string }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()
const dialog = ref<HTMLDialogElement>()
let previousOverflow = '', locked = false
function unlock() { if (locked) document.body.style.overflow = previousOverflow; locked = false }
function close() { emit('update:open', false) }
function closed() { unlock(); if (props.open) close() }
function backdrop(event: MouseEvent) {
  if (event.target !== dialog.value) return
  const rect = dialog.value.getBoundingClientRect()
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close()
}
watch(() => props.open, (open) => {
  if (open && dialog.value && !dialog.value.open) {
    previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    locked = true
    dialog.value.showModal()
  } else if (!open) { dialog.value?.close(); unlock() }
}, { flush: 'post' })
onBeforeUnmount(unlock)
</script>
