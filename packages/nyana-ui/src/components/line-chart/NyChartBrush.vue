<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

import NyButton from '../button/NyButton.vue'

// 时间段框选: 上面是整段数据的缩略曲线, 框住的部分就是折线图显示的时间段.
// 拖两边改起止时间, 拖中间整体移动, 在空白处按住拖动重新框选; 方向键左右移动、上下缩放.
// v-model 为空表示显示全部; 这时框占满整条, 在上面拖动是重新框选而不是移动.
export interface NyTimeWindow {
  start: number
  end: number
}

const props = withDefaults(
  defineProps<{
    /** 和 NyLineChart 相同: 每行 [时间 (秒), 值1, ...] */
    points: number[][]
    /** 缩略曲线用哪一列 */
    index?: number
    /** 最短可框选的秒数 */
    minSpan?: number
  }>(),
  {
    index: 1,
    minSpan: 60,
  },
)

const selection = defineModel<NyTimeWindow | undefined>()

const height = 44
const width = ref(640)
const root = ref<HTMLElement>()
let observer: ResizeObserver | undefined

onMounted(() => {
  observer = new ResizeObserver((entries) => {
    const next = Math.round(entries[0]?.contentRect.width || 0)

    if (next > 0) {
      width.value = next
    }
  })

  if (root.value) {
    observer.observe(root.value)
  }
})

onBeforeUnmount(() => observer?.disconnect())

const span = computed(() => {
  const first = props.points[0]?.[0] || 0
  const last = props.points[props.points.length - 1]?.[0] || first + 1

  return { first, last: Math.max(last, first + 1) }
})

// 数据本身不足 minSpan 时就是全部
const minimum = computed(() => Math.min(props.minSpan, span.value.last - span.value.first))

const current = computed(() =>
  selection.value && selection.value.end > selection.value.start
    ? selection.value
    : { start: span.value.first, end: span.value.last },
)

const toX = (time: number) => ((time - span.value.first) / (span.value.last - span.value.first)) * width.value
const toTime = (x: number) =>
  span.value.first + Math.min(1, Math.max(0, x / width.value)) * (span.value.last - span.value.first)

// 缩略曲线: 每两个像素取最大值, 尖峰不会被抹掉
const spark = computed(() => {
  const points = props.points.filter((point) => (point[props.index] ?? -1) >= 0)

  if (points.length < 2) {
    return ''
  }

  const columns = Math.max(Math.floor(width.value / 2), 1)
  const size = Math.max(points.length / columns, 1)
  const values: [number, number][] = []
  let peak = 0

  for (let start = 0; start < points.length; start += size) {
    const slice = points.slice(Math.floor(start), Math.max(Math.floor(start + size), Math.floor(start) + 1))
    const value = Math.max(...slice.map((point) => point[props.index]!))
    values.push([slice[slice.length - 1]![0]!, value])
    peak = Math.max(peak, value)
  }

  peak = peak || 1

  return values
    .map(
      ([time, value], position) =>
        `${position ? 'L' : 'M'}${toX(time).toFixed(1)} ${(height - 3 - (value / peak) * (height - 8)).toFixed(1)}`,
    )
    .join(' ')
})

const left = computed(() => toX(current.value.start))
const right = computed(() => toX(current.value.end))
const full = computed(
  () => !selection.value || (current.value.start <= span.value.first && current.value.end >= span.value.last),
)

function apply(start: number, end: number) {
  const length = Math.max(end - start, minimum.value)
  const from = Math.max(span.value.first, Math.min(start, span.value.last - length))
  const to = Math.min(span.value.last, from + length)

  selection.value = from <= span.value.first && to >= span.value.last ? undefined : { start: from, end: to }
}

type Drag = { mode: 'left' | 'right' | 'move' | 'new'; origin: number; start: number; end: number }
let drag: Drag | undefined

function timeAt(event: PointerEvent) {
  return toTime(event.clientX - root.value!.getBoundingClientRect().left)
}

function begin(event: PointerEvent, mode: Drag['mode']) {
  drag = { mode, origin: timeAt(event), start: current.value.start, end: current.value.end }
  ;(event.currentTarget as Element).setPointerCapture?.(event.pointerId)
  event.preventDefault()
  event.stopPropagation()
}

function moveTo(event: PointerEvent) {
  if (!drag) {
    return
  }

  const time = timeAt(event)

  if (drag.mode === 'left') {
    apply(Math.min(time, drag.end - minimum.value), drag.end)
  } else if (drag.mode === 'right') {
    apply(drag.start, Math.max(time, drag.start + minimum.value))
  } else if (drag.mode === 'move') {
    const shift = time - drag.origin
    apply(drag.start + shift, drag.end + shift)
  } else {
    apply(Math.min(drag.origin, time), Math.max(drag.origin, time))
  }
}

function finish() {
  drag = undefined
}

function onKeydown(event: KeyboardEvent) {
  const length = current.value.end - current.value.start
  const step = Math.max(length * 0.1, 1)
  const { start, end } = current.value

  if (event.key === 'ArrowLeft') {
    apply(start - step, end - step)
  } else if (event.key === 'ArrowRight') {
    apply(start + step, end + step)
  } else if (event.key === 'ArrowUp') {
    apply(start + step / 2, end - step / 2)
  } else if (event.key === 'ArrowDown') {
    apply(start - step / 2, end + step / 2)
  } else {
    return
  }

  event.preventDefault()
}

const two = (value: number) => String(value).padStart(2, '0')

function stamp(time: number) {
  const date = new Date(time * 1000)

  return `${date.getMonth() + 1}/${date.getDate()} ${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`
}

function duration(seconds: number) {
  if (seconds >= 86400) return `${(seconds / 86400).toFixed(1).replace(/\.0$/, '')} 天`
  if (seconds >= 3600) return `${(seconds / 3600).toFixed(1).replace(/\.0$/, '')} 小时`
  if (seconds >= 60) return `${Math.round(seconds / 60)} 分钟`

  return `${Math.round(seconds)} 秒`
}
</script>

<template>
  <div class="ny-chart-brush">
    <div
      ref="root"
      class="ny-chart-brush__track"
      tabindex="0"
      role="slider"
      aria-label="显示的时间段, 方向键左右移动, 上下缩放"
      :aria-valuetext="`${stamp(current.start)} 至 ${stamp(current.end)}`"
      @pointerdown="begin($event, 'new')"
      @pointermove="moveTo"
      @pointerup="finish"
      @pointercancel="finish"
      @keydown="onKeydown"
    >
      <svg :width="width" :height="height" :viewBox="`0 0 ${width} ${height}`" aria-hidden="true">
        <path :d="spark" class="ny-chart-brush__line" />
      </svg>

      <div class="ny-chart-brush__shade" :style="{ left: 0, width: `${left}px` }" />
      <div class="ny-chart-brush__shade" :style="{ left: `${right}px`, right: 0 }" />

      <div
        class="ny-chart-brush__window"
        :class="{ 'is-full': full }"
        :style="{ left: `${left}px`, width: `${Math.max(right - left, 2)}px` }"
        @pointerdown="begin($event, full ? 'new' : 'move')"
        @pointermove="moveTo"
        @pointerup="finish"
        @pointercancel="finish"
      >
        <span
          class="ny-chart-brush__handle is-left"
          @pointerdown="begin($event, 'left')"
          @pointermove="moveTo"
          @pointerup="finish"
          @pointercancel="finish"
        />
        <span
          class="ny-chart-brush__handle is-right"
          @pointerdown="begin($event, 'right')"
          @pointermove="moveTo"
          @pointerup="finish"
          @pointercancel="finish"
        />
      </div>
    </div>

    <div class="ny-chart-brush__info">
      <span>{{ stamp(current.start) }} – {{ stamp(current.end) }} · {{ duration(current.end - current.start) }}</span>
      <NyButton size="sm" variant="text" :disabled="full" @click="selection = undefined">显示全部</NyButton>
    </div>
  </div>
</template>
