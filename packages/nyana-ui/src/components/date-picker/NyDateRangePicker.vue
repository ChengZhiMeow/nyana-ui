<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'

import NyIcon from '../icon/NyIcon.vue'
import NyInputShell from '../input/NyInputShell.vue'

import { usePopup } from '../../composables/usePopup'
import type { NyPlacement, NySize, NyVariant } from '../../types'

// 日期区间: 一个框里选起止日期. 第一次点选开始日期, 第二次点选结束日期 (比开始早时自动对调), 选完关闭.
// 起止分成 v-model:start 与 v-model:end 两个值, 任意一端可以为空 (不限); 清空会清掉两端.
export interface NyDateRangePreset {
  label: string
  start: string | null
  end: string | null
}

const props = withDefaults(
  defineProps<{
    size?: NySize
    variant?: NyVariant
    disabled?: boolean
    readonly?: boolean
    invalid?: boolean
    clearable?: boolean
    startPlaceholder?: string
    endPlaceholder?: string
    separator?: string
    placement?: NyPlacement
    min?: string
    max?: string
    disabledDate?: (date: string) => boolean
    weekStart?: 0 | 1
    /** 面板底部的快捷选项, 例如 本月 / 近 7 天 */
    presets?: NyDateRangePreset[]
  }>(),
  {
    size: 'md',
    variant: 'outline',
    disabled: false,
    readonly: false,
    invalid: false,
    clearable: true,
    startPlaceholder: '开始日期',
    endPlaceholder: '结束日期',
    separator: '至',
    placement: 'bottom-start',
    min: undefined,
    max: undefined,
    disabledDate: undefined,
    weekStart: 1,
    presets: () => [],
  },
)

const emit = defineEmits<{
  (event: 'change', payload: { start: string | null; end: string | null }): void
  (event: 'clear'): void
}>()

const start = defineModel<string | null>('start', { default: null })
const end = defineModel<string | null>('end', { default: null })

interface NyDateCell {
  text: string
  day: number
  outside: boolean
  disabled: boolean
  today: boolean
}

const WEEK_LABELS = ['日', '一', '二', '三', '四', '五', '六']
const ARROW_STEPS: Record<string, number | undefined> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

const visible = ref(false)
const focused = ref(false)
const gridFocused = ref(false)
const cursorText = ref('')
// 已点了开始日期、还没点结束日期时的开始日期; 悬停的日期用来预览区间
const pending = ref<string | null>(null)
const hoverText = ref<string | null>(null)

const triggerRef = ref<HTMLElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const gridRef = ref<HTMLElement | null>(null)

const today = ref(toText(new Date()))
const view = ref(monthOf(today.value))
const gridId = useId()

function pad(value: number) {
  return value < 10 ? `0${value}` : String(value)
}

function toText(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function monthOf(text: string) {
  const matched = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)

  return matched ? { year: Number(matched[1]), month: Number(matched[2]) } : { year: 1970, month: 1 }
}

function shiftDay(text: string, offset: number) {
  const matched = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)

  if (!matched) {
    return text
  }

  return toText(new Date(Number(matched[1]), Number(matched[2]) - 1, Number(matched[3]) + offset))
}

const { style } = usePopup({
  open: visible,
  trigger: triggerRef,
  panel: panelRef,
  placement: () => props.placement,
  offset: () => 6,
  matchWidth: () => false,
  onOutside: () => close(),
  onEscape: () => close(true),
})

const hasValue = computed(() => !!(start.value || end.value))
const ringVisible = computed(() => focused.value || visible.value)

const weekLabels = computed(() => (props.weekStart === 1 ? [...WEEK_LABELS.slice(1), WEEK_LABELS[0]] : WEEK_LABELS))

function isDisabled(text: string) {
  if (props.min && text < props.min) return true
  if (props.max && text > props.max) return true

  return props.disabledDate?.(text) ?? false
}

// 正在显示的区间: 选结束日期途中按悬停的日期预览
const shownRange = computed(() => {
  if (pending.value) {
    const other = hoverText.value || pending.value

    return other < pending.value ? [other, pending.value] : [pending.value, other]
  }

  return [start.value, end.value]
})

const cells = computed<NyDateCell[]>(() => {
  const { year, month } = view.value
  const offset = (new Date(year, month - 1, 1).getDay() - props.weekStart + 7) % 7
  const list: NyDateCell[] = []

  for (let index = 0; index < 42; index++) {
    const date = new Date(year, month - 1, index - offset + 1)
    const text = toText(date)

    list.push({
      text,
      day: date.getDate(),
      outside: date.getMonth() + 1 !== month,
      disabled: isDisabled(text),
      today: text === today.value,
    })
  }

  return list
})

const rows = computed(() => {
  const result: NyDateCell[][] = []

  for (let index = 0; index < cells.value.length; index += 7) {
    result.push(cells.value.slice(index, index + 7))
  }

  return result
})

function cellClass(cell: NyDateCell) {
  const [from, to] = shownRange.value

  return {
    'is-outside': cell.outside,
    'is-today': cell.today,
    'is-selected': cell.text === from || cell.text === to,
    'is-in-range': !!from && !!to && cell.text > from && cell.text < to,
    'is-cursor': gridFocused.value && cell.text === cursorText.value,
    'is-disabled': cell.disabled,
  }
}

function commit(from: string | null, to: string | null) {
  start.value = from
  end.value = to
  emit('change', { start: from, end: to })
}

function open() {
  if (props.disabled || props.readonly) return

  visible.value = true
}

function close(refocus = false) {
  if (!visible.value) return

  visible.value = false

  if (refocus) {
    triggerRef.value?.focus()
  }
}

function clear() {
  pending.value = null
  commit(null, null)
  emit('clear')
}

function pick(cell: NyDateCell) {
  if (cell.disabled) return

  if (!pending.value) {
    pending.value = cell.text
    cursorText.value = cell.text

    return
  }

  const [from, to] = cell.text < pending.value ? [cell.text, pending.value] : [pending.value, cell.text]
  pending.value = null
  commit(from, to)
  close(true)
}

function applyPreset(preset: NyDateRangePreset) {
  pending.value = null
  commit(preset.start, preset.end)
  close(true)
}

function shiftMonth(step: number) {
  const total = view.value.year * 12 + (view.value.month - 1) + step

  view.value = { year: Math.floor(total / 12), month: (total % 12) + 1 }
}

function moveCursor(offset: number) {
  const next = shiftDay(cursorText.value || start.value || today.value, offset)
  const month = monthOf(next)

  cursorText.value = next

  if (pending.value) {
    hoverText.value = next
  }

  if (month.year !== view.value.year || month.month !== view.value.month) {
    view.value = month
  }
}

function onGridKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    event.preventDefault()

    const cell = cells.value.find((item) => item.text === cursorText.value)

    if (cell) pick(cell)

    return
  }

  if (event.key === 'Escape') {
    event.preventDefault()
    close(true)

    return
  }

  if (event.key === 'PageUp' || event.key === 'PageDown') {
    event.preventDefault()
    shiftMonth(event.key === 'PageUp' ? -1 : 1)

    return
  }

  const offset = ARROW_STEPS[event.key]

  if (offset === undefined) return

  event.preventDefault()
  moveCursor(offset)
}

function onTriggerClick(event: MouseEvent) {
  if ((event.target as Element | null)?.closest('.ny-shell__clear')) return

  if (visible.value) {
    close(true)

    return
  }

  open()
}

function onTriggerKeydown(event: KeyboardEvent) {
  if (props.disabled || props.readonly) return

  if (event.key === 'Escape' && visible.value) {
    event.preventDefault()
    close(true)

    return
  }

  if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
    event.preventDefault()
    open()
  }
}

watch(visible, async (opened) => {
  pending.value = null
  hoverText.value = null

  if (!opened) {
    gridFocused.value = false

    return
  }

  today.value = toText(new Date())
  cursorText.value = start.value || end.value || today.value
  view.value = monthOf(cursorText.value)

  await nextTick()
  gridRef.value?.focus()
})

defineExpose({ open, close, clear, focus: () => triggerRef.value?.focus() })
</script>

<template>
  <div
    ref="triggerRef"
    class="ny-datepicker ny-daterange"
    :class="[`ny-datepicker--${size}`, { 'is-open': visible, 'is-disabled': disabled, 'is-invalid': invalid }]"
    role="button"
    aria-haspopup="dialog"
    :tabindex="disabled ? -1 : 0"
    :aria-expanded="visible"
    :aria-controls="visible ? gridId : undefined"
    :aria-disabled="disabled || undefined"
    :aria-invalid="invalid || undefined"
    @click="onTriggerClick"
    @keydown="onTriggerKeydown"
    @focus="focused = true"
    @blur="focused = false"
  >
    <NyInputShell
      clear-replaces-suffix
      :size="size"
      :variant="variant"
      :disabled="disabled"
      :readonly="readonly"
      :invalid="invalid"
      :focused="ringVisible"
      :clearable="clearable"
      :has-value="hasValue"
      @clear="clear"
    >
      <span class="ny-daterange__value">
        <span :class="{ 'is-placeholder': !start }">{{ start || startPlaceholder }}</span>
        <span class="ny-daterange__separator">{{ separator }}</span>
        <span :class="{ 'is-placeholder': !end }">{{ end || endPlaceholder }}</span>
      </span>

      <template #suffix>
        <NyIcon class="ny-datepicker__icon" name="calendar" :size="15" />
      </template>
    </NyInputShell>
  </div>

  <Teleport to="body">
    <transition name="ny-zoom" :duration="160">
      <div v-if="visible" ref="panelRef" class="ny-pop ny-datepicker__panel ny-daterange__panel" :style="style">
        <div class="ny-datepicker__head">
          <button class="ny-datepicker__nav" type="button" title="上个月" tabindex="-1" @click="shiftMonth(-1)">
            <NyIcon name="chevron-left" :size="16" />
          </button>

          <span class="ny-datepicker__title">{{ view.year }} 年 {{ view.month }} 月</span>

          <button class="ny-datepicker__nav" type="button" title="下个月" tabindex="-1" @click="shiftMonth(1)">
            <NyIcon name="chevron-right" :size="16" />
          </button>
        </div>

        <p class="ny-daterange__tip">{{ pending ? '再选结束日期' : '先选开始日期' }}</p>

        <div
          :id="gridId"
          ref="gridRef"
          class="ny-datepicker__grid"
          role="grid"
          tabindex="0"
          :aria-label="`${view.year} 年 ${view.month} 月`"
          :aria-activedescendant="cursorText ? `${gridId}-${cursorText}` : undefined"
          @keydown="onGridKeydown"
          @focus="gridFocused = true"
          @blur="gridFocused = false"
          @mouseleave="hoverText = null"
        >
          <div class="ny-datepicker__row" role="row">
            <span v-for="label in weekLabels" :key="label" class="ny-datepicker__week" role="columnheader">
              {{ label }}
            </span>
          </div>

          <div v-for="row in rows" :key="row[0].text" class="ny-datepicker__row" role="row">
            <div
              v-for="cell in row"
              :id="`${gridId}-${cell.text}`"
              :key="cell.text"
              class="ny-datepicker__day"
              :class="cellClass(cell)"
              role="gridcell"
              :aria-label="cell.text"
              :aria-selected="cellClass(cell)['is-selected']"
              :aria-disabled="cell.disabled || undefined"
              @click="pick(cell)"
              @mouseenter="hoverText = cell.text"
            >
              {{ cell.day }}
            </div>
          </div>
        </div>

        <div v-if="presets.length" class="ny-daterange__presets">
          <button
            v-for="preset in presets"
            :key="preset.label"
            class="ny-daterange__preset"
            type="button"
            @click="applyPreset(preset)"
          >
            {{ preset.label }}
          </button>
        </div>
      </div>
    </transition>
  </Teleport>
</template>
