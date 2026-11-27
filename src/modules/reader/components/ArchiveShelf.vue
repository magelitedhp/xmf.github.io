<template>
  <div ref="shelf" class="archive-shelf">
    <div class="archive-shelf-stage" :class="{ dragging }" :style="{ height: `${geometry.rowHeight}px` }" aria-label="立体书架，左右滑动切换书籍" @pointerdown="startDrag" @pointermove="moveDrag" @pointerup="endDrag" @pointercancel="cancelDrag" @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)">
      <button v-for="volume in volumes" :key="volume.slot" class="archive-volume" :tabindex="volume.selected ? 0 : -1" :aria-label="`${volume.book.title}，${volume.selected ? '打开书籍' : '切换到这本书'}`" :style="volume.style" @click="select(volume.slot)">
        <span class="archive-volume-shadow" />
        <span class="archive-volume-spine"><small>{{ String(volume.number).padStart(2, '0') }}</small><span>{{ volume.book.title }}</span><i /></span>
        <span class="archive-volume-face"><span class="archive-code">NO.{{ String(volume.number).padStart(3, '0') }}</span><ReaderCover :book="volume.book" :width="geometry.cover - 20" /><span class="archive-code">BK-{{ String(volume.number).padStart(5, '0') }}</span></span>
        <span class="archive-volume-cap" />
      </button>
    </div>
    <RouterLink v-if="activeBook" class="archive-shelf-caption" :to="`/read/book/${activeBook.id}`"><div><h3>{{ activeBook.title }}</h3><p>{{ activeBook.author }} · {{ activeBook.chapters.length }} 章</p></div><ReaderIcon name="next" /></RouterLink>
    <div class="archive-shelf-pagination"><span class="archive-code">{{ activeBook?.format.toUpperCase() }} / LOCAL ARCHIVE</span><div><button class="reader-icon-button bare" aria-label="上一本书" :disabled="activeIndex === 0" @click="step(-1)"><ReaderIcon name="back" /></button><span class="archive-code">{{ String(activeIndex + 1).padStart(2, '0') }} / {{ String(books.length).padStart(2, '0') }}</span><button class="reader-icon-button bare" aria-label="下一本书" :disabled="activeIndex >= books.length - 1" @click="step(1)"><ReaderIcon name="next" /></button></div></div>
  </div>
</template>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import type { LibraryBook } from '../types'
import ReaderCover from './ReaderCover.vue'
import ReaderIcon from './ReaderIcon.vue'
const props = defineProps<{ books: LibraryBook[] }>()
const router = useRouter(), shelf = ref<HTMLElement>(), width = ref(342), focus = ref(0), dragging = ref(false)
let observer: ResizeObserver | undefined, dragStart = 0, startFocus = 0, dragged = false
const clampIndex = (value: number) => Math.max(0, Math.min(value, props.books.length - 1))
const activeIndex = computed(() => clampIndex(Math.round(focus.value)))
const activeBook = computed(() => props.books[activeIndex.value])
const geometry = computed(() => {
  const viewport = Math.min(width.value, 520)
  const spine = Math.max(14, Math.min(18, viewport * .043)), cover = Math.max(100, Math.min(128, viewport * .32))
  const height = (cover - 20) * 166 / 118 + 54, baseY = cover * .30 + height * .60 + 12
  return { viewport, spine, cover, height, baseY, pitch: spine + 11, rowHeight: baseY + height + 60 }
})
const volumes = computed(() => {
  if (!props.books.length) return []
  const g = geometry.value, center = activeIndex.value
  const start = g.viewport / 2 - (g.spine + g.cover * .66) / 2 + g.cover * .84 * .66
  return props.books.map((book, slot) => {
    const distance = slot - focus.value
    const phase = Math.min(1, Math.abs(distance) / 1.48), weight = .5 + .5 * Math.cos(phase * Math.PI)
    const pull = g.cover * .84 * weight * (1.24 - .24 * weight), lift = weight * weight * (3 - 2 * weight)
    const rail = Math.max(-7, Math.min(7, distance))
    const x = start + distance * g.pitch - pull * .66, y = g.baseY + pull * .30 - g.height * .60 * lift + rail * 2.5 + rail * rail * .45
    return { slot, selected: slot === center, number: slot + 1, book, style: {
      left: `${x}px`, top: `${y}px`, width: `${g.spine + g.cover * .66}px`, height: `${g.height}px`, zIndex: slot + 1,
      '--spine': `${g.spine}px`, '--cover': `${g.cover}px`, '--height': `${g.height}px`, '--cap-rise': `${g.cover * .30}px`,
    } }
  })
})
function step(delta: number) { focus.value = clampIndex(Math.round(focus.value) + delta) }
function select(slot: number) { if (dragged) return; if (slot === Math.round(focus.value) && activeBook.value) void router.push(`/read/book/${activeBook.value.id}`); else focus.value = slot }
function startDrag(event: PointerEvent) { if (event.button !== 0 || props.books.length < 2) return; dragStart = event.clientX; startFocus = focus.value; dragged = false; dragging.value = true }
function moveDrag(event: PointerEvent) {
  if (!dragging.value) return
  const distance = event.clientX - dragStart
  if (Math.abs(distance) > 6) { dragged = true; (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId); focus.value = clampIndex(startFocus - distance / geometry.value.pitch) }
}
function endDrag() { if (!dragging.value) return; dragging.value = false; focus.value = clampIndex(Math.round(focus.value)) }
function cancelDrag() { endDrag(); dragged = false }
watch(() => props.books, () => { focus.value = 0 })
onMounted(() => { observer = new ResizeObserver(([entry]) => { width.value = entry.contentRect.width }); if (shelf.value) observer.observe(shelf.value) })
onBeforeUnmount(() => observer?.disconnect())
</script>
