<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

// 监控折线图 (纯 SVG): 每张图只放同一种单位, 不做双坐标轴.
// points 每一行是 [时间 (秒), 值1, 值2, ...], series 指明用哪一列. 点很多 (6 小时 21600 个) 时按图宽分桶,
// mode 为 max 时取桶里的最大值 (读写、带宽这类速率不把尖峰平均掉), 否则取平均. 悬停显示竖线和这一时刻的数值.
export interface NyLineChartSeries {
  /** points 里的列号 */
  index: number
  label: string
  /** 1-5 用图表系列色 --ny-chart-N, 也可以写任意 CSS 颜色; 默认按顺序取 */
  color?: number | string
}

const props = withDefaults(
  defineProps<{
    title?: string
    points: number[][]
    series: NyLineChartSeries[]
    format?: (value: number) => string
    /** 纵轴上限; 不传按数据自动取 1、2、5 的倍数 */
    max?: number
    mode?: 'avg' | 'max'
    /** 字节类数据按 1024 进位取上限 */
    binary?: boolean
    height?: number
    emptyText?: string
  }>(),
  {
    title: '',
    format: (value: number) => String(Math.round(value * 100) / 100),
    max: undefined,
    mode: 'avg',
    binary: false,
    height: 180,
    emptyText: '暂无数据',
  },
)

// 按图表实际宽度 (像素) 排版, 不拉伸: 坐标文字和曲线末端的名字才能和曲线对齐.
const padLeft = 68
const padRight = 48
const padTop = 10
const padBottom = 24
const width = ref(640)
const plotW = computed(() => Math.max(width.value - padLeft - padRight, 40))
const plotH = computed(() => props.height - padTop - padBottom)
const plot = ref<HTMLElement>()
let observer: ResizeObserver | undefined

onMounted(() => {
  observer = new ResizeObserver((entries) => {
    const next = Math.round(entries[0]?.contentRect.width || 0)

    if (next > 0) {
      width.value = next
    }
  })

  if (plot.value) {
    observer.observe(plot.value)
  }
})

onBeforeUnmount(() => observer?.disconnect())

function colorOf(item: NyLineChartSeries, position: number) {
  const color = item.color ?? position + 1

  return typeof color === 'number' ? `var(--ny-chart-${((color - 1) % 5) + 1})` : color
}

const lines = computed(() => props.series.map((item, position) => ({ ...item, stroke: colorOf(item, position) })))

// 值小于 0 的点表示缺数据, 不画
const buckets = computed(() => {
  const points = props.points.filter((point) => props.series.every((item) => (point[item.index] ?? -1) >= 0))
  const columns = Math.floor(plotW.value)

  if (points.length <= columns) {
    return points
  }

  const size = points.length / columns
  const out: number[][] = []

  for (let bucket = 0; bucket < columns; bucket++) {
    const from = Math.floor(bucket * size)
    const slice = points.slice(from, Math.max(Math.floor((bucket + 1) * size), from + 1))
    const merged = [...slice[slice.length - 1]!]

    for (const item of props.series) {
      const values = slice.map((point) => point[item.index]!)
      merged[item.index] =
        props.mode === 'max' ? Math.max(...values) : values.reduce((sum, value) => sum + value, 0) / values.length
    }

    out.push(merged)
  }

  return out
})

// 纵轴上限取好看的数: 1、2、5 的倍数; 字节类按 1024 进位 (显示成 10 MB/s 而不是 9.5 MB/s)
const top = computed(() => {
  if (props.max && props.max > 0) {
    return props.max
  }

  let peak = 0

  for (const point of buckets.value) {
    for (const item of props.series) {
      peak = Math.max(peak, point[item.index]!)
    }
  }

  if (peak <= 0) {
    return 1
  }

  if (props.binary) {
    const power = 1024 ** Math.floor(Math.log(peak) / Math.log(1024))
    const scaled = peak / power

    return ([1, 2, 5, 10, 20, 50, 100, 200, 500].find((step) => scaled <= step) || 1024) * power
  }

  const power = 10 ** Math.floor(Math.log10(peak))
  const scaled = peak / power

  return (scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10) * power
})

const range = computed(() => {
  const first = buckets.value[0]?.[0] || 0
  const last = buckets.value[buckets.value.length - 1]?.[0] || first + 1

  return { first, last: Math.max(last, first + 1) }
})

const x = (time: number) => padLeft + ((time - range.value.first) / (range.value.last - range.value.first)) * plotW.value
const y = (value: number) => padTop + plotH.value - Math.min(1, Math.max(0, value / top.value)) * plotH.value

const paths = computed(() =>
  lines.value.map((item) => {
    const line = buckets.value
      .map((point, index) => `${index ? 'L' : 'M'}${x(point[0]!).toFixed(1)} ${y(point[item.index]!).toFixed(1)}`)
      .join(' ')
    const first = buckets.value[0]
    const last = buckets.value[buckets.value.length - 1]
    const bottom = padTop + plotH.value
    const area =
      first && last ? `${line} L${x(last[0]!).toFixed(1)} ${bottom} L${x(first[0]!).toFixed(1)} ${bottom} Z` : ''

    return { ...item, line, area }
  }),
)

const grid = computed(() =>
  [0, 0.5, 1].map((ratio) => ({
    y: padTop + plotH.value - ratio * plotH.value,
    label: props.format(top.value * ratio),
  })),
)

const two = (value: number) => String(value).padStart(2, '0')

function clock(time: number) {
  const date = new Date(time * 1000)
  const span = range.value.last - range.value.first

  if (span > 2 * 86400) {
    return `${date.getMonth() + 1}/${date.getDate()} ${two(date.getHours())}:00`
  }

  return span < 600
    ? `${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`
    : `${two(date.getHours())}:${two(date.getMinutes())}`
}

const ticks = computed(() =>
  buckets.value.length
    ? [range.value.first, (range.value.first + range.value.last) / 2, range.value.last].map((time, index) => ({
        x: x(time),
        label: clock(time),
        align: ['start', 'middle', 'end'][index],
      }))
    : [],
)

// 多条线时末端直接标名字, 离得太近时错开, 不重叠
const endLabels = computed(() => {
  const latest = buckets.value[buckets.value.length - 1]

  if (!latest || props.series.length < 2) {
    return []
  }

  const bottom = padTop + plotH.value - 6
  const labels = lines.value
    .map((item) => ({ ...item, top: Math.min(y(latest[item.index]!), bottom) }))
    .sort((a, b) => b.top - a.top)

  for (let index = 1; index < labels.length; index++) {
    if (labels[index - 1]!.top - labels[index]!.top < 14) {
      labels[index]!.top = labels[index - 1]!.top - 14
    }
  }

  return labels
})

const hover = ref<number[]>()
const hoverX = ref(0)
const svg = ref<SVGSVGElement>()

// 悬停: 找到离鼠标最近的点
function onMove(event: MouseEvent) {
  const box = svg.value?.getBoundingClientRect()

  if (!box || !buckets.value.length) {
    return
  }

  const time =
    range.value.first + ((event.clientX - box.left - padLeft) / plotW.value) * (range.value.last - range.value.first)
  let best = buckets.value[0]!

  for (const point of buckets.value) {
    if (Math.abs(point[0]! - time) < Math.abs(best[0]! - time)) {
      best = point
    }
  }

  hover.value = best
  hoverX.value = x(best[0]!)
}

const hoverTime = (time: number) => new Date(time * 1000).toLocaleString()
</script>

<template>
  <section ref="plot" class="ny-line-chart">
    <header v-if="title || series.length > 1 || $slots.actions" class="ny-line-chart__head">
      <strong v-if="title" class="ny-line-chart__title">{{ title }}</strong>

      <div class="ny-line-chart__side">
        <div v-if="series.length > 1" class="ny-line-chart__legend">
          <span v-for="item in lines" :key="item.index"><i :style="{ background: item.stroke }" />{{ item.label }}</span>
        </div>

        <slot name="actions" />
      </div>
    </header>

    <div v-if="!buckets.length" class="ny-line-chart__empty" :style="{ height: `${height}px` }">{{ emptyText }}</div>

    <div v-else class="ny-line-chart__plot" :style="{ height: `${height}px` }" @mouseleave="hover = undefined">
      <svg
        ref="svg"
        :viewBox="`0 0 ${width} ${height}`"
        :width="width"
        :height="height"
        role="img"
        :aria-label="title"
        @mousemove="onMove"
      >
        <g class="ny-line-chart__grid">
          <line v-for="line in grid" :key="line.y" :x1="padLeft" :x2="width - padRight" :y1="line.y" :y2="line.y" />
        </g>

        <template v-for="item in paths" :key="item.index">
          <path v-if="series.length === 1" class="ny-line-chart__area" :d="item.area" :style="{ fill: item.stroke }" />
          <path
            class="ny-line-chart__line"
            :d="item.line"
            :style="{ stroke: item.stroke }"
            vector-effect="non-scaling-stroke"
          />
        </template>

        <line v-if="hover" class="ny-line-chart__cursor" :x1="hoverX" :x2="hoverX" :y1="padTop" :y2="padTop + plotH" />
      </svg>

      <span
        v-for="line in grid"
        :key="`label${line.y}`"
        class="ny-line-chart__ylabel"
        :style="{ top: `${line.y}px`, width: `${padLeft - 8}px` }"
        >{{ line.label }}</span
      >

      <span
        v-for="tick in ticks"
        :key="`tick${tick.align}`"
        class="ny-line-chart__xlabel"
        :class="`is-${tick.align}`"
        :style="{ left: `${tick.x}px` }"
        >{{ tick.label }}</span
      >

      <span
        v-for="item in endLabels"
        :key="`end${item.index}`"
        class="ny-line-chart__end"
        :style="{ top: `${item.top}px`, width: `${padRight - 6}px` }"
        >{{ item.label }}</span
      >

      <div
        v-if="hover"
        class="ny-line-chart__tooltip"
        :class="{ 'is-left': hoverX > width * 0.6 }"
        :style="{ left: `${hoverX}px` }"
      >
        <small>{{ hoverTime(hover[0]!) }}</small>
        <span v-for="item in lines" :key="`tip${item.index}`">
          <i :style="{ background: item.stroke }" />{{ item.label }}
          <b>{{ format(hover[item.index]!) }}</b>
        </span>
      </div>
    </div>
  </section>
</template>
