<script setup lang="ts">
import { computed, ref } from 'vue'

import { NyChartBrush, NyLineChart } from '@chengzhimeow/nyana-ui'
import type { NyTimeWindow } from '@chengzhimeow/nyana-ui'

import ApiTable from '@/components/ApiTable.vue'
import DemoBlock from '@/components/DemoBlock.vue'
import DocPage from '@/components/DocPage.vue'

// 演示数据: 6 小时、每 10 秒一个点, 第 1 列 CPU (%), 第 2、3 列入站 / 出站带宽 (字节/秒)
const now = Math.floor(Date.now() / 1000)
const points: number[][] = []

for (let index = 0; index < 2160; index++) {
  const time = now - (2160 - index) * 10
  const wave = Math.sin(index / 90) * 18 + Math.sin(index / 13) * 6
  const spike = index % 400 === 0 ? 30 : 0

  points.push([
    time,
    Math.max(2, 32 + wave + spike + Math.random() * 6),
    Math.max(0, (2.4 + Math.sin(index / 70) + Math.random() * 0.8) * 1024 * 1024 + (spike ? 6 * 1024 * 1024 : 0)),
    Math.max(0, (0.9 + Math.cos(index / 50) * 0.4 + Math.random() * 0.3) * 1024 * 1024),
  ])
}

const window = ref<NyTimeWindow>()
const shown = computed(() =>
  window.value ? points.filter((point) => point[0]! >= window.value!.start && point[0]! <= window.value!.end) : points,
)

const percent = (value: number) => `${value.toFixed(0)}%`

function bytes(value: number) {
  const units = ['B/s', 'KB/s', 'MB/s', 'GB/s']
  let index = 0

  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index++
  }

  return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`
}

const codeBasic = `<NyLineChart title="CPU" :points="points" :series="[{ index: 1, label: 'CPU' }]" :max="100" :format="percent" />`

const codeMulti = `<NyLineChart
  title="网络"
  :points="points"
  :series="[{ index: 2, label: '入站' }, { index: 3, label: '出站' }]"
  mode="max"
  binary
  :format="bytes"
/>`

const codeBrush = `<NyChartBrush v-model="window" :points="points" :index="1" />
<NyLineChart :points="shown" :series="[{ index: 1, label: 'CPU' }]" :format="percent" />

// shown = window ? points.filter((p) => p[0] >= window.start && p[0] <= window.end) : points`

const chartProps = [
  { name: 'points', type: 'number[][]', desc: '每行 [时间 (秒), 值1, 值2, ...]; 值小于 0 表示缺数据, 不画' },
  { name: 'series', type: 'NyLineChartSeries[]', desc: '{ index: 列号, label, color?: 1-5 或 CSS 颜色 }; 只有一条时画面积' },
  { name: 'title', type: 'string', desc: '左上角标题' },
  { name: 'format', type: '(value: number) => string', desc: '纵轴与悬停提示的数值格式' },
  { name: 'max', type: 'number', desc: '纵轴上限; 不传按数据取 1、2、5 的倍数' },
  { name: 'mode', type: `'avg' | 'max'`, default: `'avg'`, desc: '点比像素多时每组取平均或最大值; 速率类用 max, 尖峰不被抹平' },
  { name: 'binary', type: 'boolean', default: 'false', desc: '字节类数据按 1024 进位取上限' },
  { name: 'height', type: 'number', default: '180', desc: '图表高度 (像素)' },
  { name: 'emptyText', type: 'string', default: `'暂无数据'`, desc: '没有数据时的文字' },
]

const brushProps = [
  { name: 'v-model', type: 'NyTimeWindow | undefined', desc: '{ start, end } (秒); undefined 表示显示全部' },
  { name: 'points', type: 'number[][]', desc: '与 NyLineChart 相同的数据' },
  { name: 'index', type: 'number', default: '1', desc: '缩略曲线用哪一列' },
  { name: 'minSpan', type: 'number', default: '60', desc: '最短可框选的秒数' },
]
</script>

<template>
  <DocPage
    title="LineChart 折线图"
    desc="纯 SVG 的监控折线图, 不依赖图表库。按图宽分组, 几万个点也不卡; 悬停显示竖线和这一时刻的数值。配合 ChartBrush 框选时间段。"
  >
    <DemoBlock title="单条曲线" desc="一条线时画浅色面积; 纵轴上限可以固定 (百分比固定 100)。" :code="codeBasic">
      <NyLineChart title="CPU" :points="points" :series="[{ index: 1, label: 'CPU' }]" :max="100" :format="percent" />
    </DemoBlock>

    <DemoBlock
      title="多条对比"
      desc="同一单位的两条线放在一张图里, 末端直接标名字; 速率类用 mode=&quot;max&quot; 保住尖峰, binary 按 1024 取整。"
      :code="codeMulti"
    >
      <NyLineChart
        title="网络"
        :points="points"
        :series="[
          { index: 2, label: '入站' },
          { index: 3, label: '出站' },
        ]"
        mode="max"
        binary
        :format="bytes"
      />
    </DemoBlock>

    <DemoBlock
      title="ChartBrush 时间段框选"
      desc="拖两边改起止, 拖中间整体移动, 在空白处拖动重新框选; 获得焦点后方向键左右移动、上下缩放。"
      :code="codeBrush"
    >
      <div style="display: grid; gap: 12px">
        <NyChartBrush v-model="window" :points="points" :index="1" />
        <NyLineChart :points="shown" :series="[{ index: 1, label: 'CPU' }]" :max="100" :format="percent" />
      </div>
    </DemoBlock>

    <template #api>
      <ApiTable title="LineChart Props" :rows="chartProps" />
      <ApiTable title="LineChart Slots" kind="slots" :rows="[{ name: 'actions', desc: '标题行右侧, 例如时间范围切换' }]" />
      <ApiTable title="ChartBrush Props" :rows="brushProps" />
    </template>
  </DocPage>
</template>
