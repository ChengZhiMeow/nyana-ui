<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

import NyIcon from '../icon/NyIcon.vue'

import { usePopup } from '../../composables/usePopup'

import type { NySize } from '../../types'

// 候选标签: value 是存下来的值, label 是显示的名字 (例如存英文分类名、显示中文), desc 显示在右边 (例如 "已用 3 次"),
// count 越大越靠前
export interface NyTagOption {
  value: string
  label?: string
  desc?: string
  count?: number
}

type NyTagSource = (string | NyTagOption)[]

const props = withDefaults(
  defineProps<{
    max?: number
    placeholder?: string
    maxlength?: number
    disabled?: boolean
    size?: NySize
    invalid?: boolean
    suggest?: NyTagSource | ((keyword: string) => NyTagSource | Promise<NyTagSource>)
    debounce?: number
    // 候选面板的标题
    suggestTitle?: string
  }>(),
  {
    max: 8,
    placeholder: '',
    maxlength: 20,
    disabled: false,
    size: 'md',
    invalid: false,
    debounce: 180,
    suggestTitle: '候选标签',
  },
)

const model = defineModel<string[]>({ default: () => [] })

const emit = defineEmits<{
  (event: 'add', value: string): void
  (event: 'remove', value: string): void
  (event: 'change', value: string[]): void
}>()

const shellRef = ref<HTMLElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)

const draft = ref('')
const focused = ref(false)
const open = ref(false)
const candidates = ref<NyTagOption[]>([])
// 见过的候选项, 用来把已选的值显示成 label、把输入的 label 存成 value
const known = new Map<string, NyTagOption>()

function toOption(item: string | NyTagOption): NyTagOption {
  return typeof item === 'string' ? { value: item } : item
}

function remember(list: NyTagOption[]) {
  for (const item of list) known.set(item.value, item)
}

watch(
  () => props.suggest,
  (source) => {
    if (Array.isArray(source)) remember(source.map(toOption))
  },
  { immediate: true },
)

function labelOf(value: string) {
  return known.get(value)?.label || value
}
const activeIndex = ref(-1)

let timer: ReturnType<typeof setTimeout> | null = null

const { style } = usePopup({
  open,
  trigger: shellRef,
  panel: panelRef,
  placement: () => 'bottom-start',
  matchWidth: () => true,
  onOutside: () => close(),
  onEscape: () => close(),
})

const reachedMax = computed(() => model.value.length >= props.max)

const classes = computed(() => [
  `ny-tag-input--${props.size}`,
  {
    'is-focused': focused.value,
    'is-disabled': props.disabled,
    'is-invalid': props.invalid,
    'is-full': reachedMax.value,
  },
])

function close() {
  open.value = false
  activeIndex.value = -1
}

function commit(next: string[]) {
  model.value = next
  emit('change', next)
}

function add(raw: string) {
  // 全角逗号也当作分隔符; 输入的是候选项的 label 时存成对应的 value
  const text = raw.trim().replace(/[,，]+$/, '').trim()
  const value = [...known.values()].find((item) => item.label === text)?.value || text

  if (!value || props.disabled || reachedMax.value) {
    close()

    return
  }

  draft.value = ''

  if (model.value.includes(value)) {
    close()

    return
  }

  commit([...model.value, value])
  emit('add', value)
  close()
}

function removeAt(index: number) {
  if (props.disabled) {
    return
  }

  const value = model.value[index]

  if (value === undefined) {
    return
  }

  commit(model.value.filter((_, position) => position !== index))
  emit('remove', value)
}

function onBackspace() {
  if (draft.value || model.value.length === 0) {
    return
  }

  removeAt(model.value.length - 1)
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    event.preventDefault()

    const picked = candidates.value[activeIndex.value]

    add(picked?.value ?? draft.value)

    return
  }

  if (event.key === 'Backspace') {
    onBackspace()

    return
  }

  if (event.key === 'Escape') {
    close()

    return
  }

  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    if (!open.value || candidates.value.length === 0) {
      return
    }

    event.preventDefault()

    const step = event.key === 'ArrowDown' ? 1 : -1
    const count = candidates.value.length

    activeIndex.value = (activeIndex.value + step + count) % count

    return
  }

  if (event.key === ',' || event.key === '，') {
    event.preventDefault()
    add(draft.value)
  }
}

async function resolveSuggest(keyword: string): Promise<NyTagOption[]> {
  const source = props.suggest

  if (!source) {
    return []
  }

  const list = (typeof source === 'function' ? await source(keyword) : source).map(toOption)
  remember(list)
  const used = new Set(model.value)
  const lower = keyword.toLowerCase()

  // 固定列表在这里按关键字过滤; 函数来源已经按关键字查过, 不再过滤
  return list
    .filter((item) => !used.has(item.value) && item.value !== keyword)
    .filter(
      (item) =>
        typeof source === 'function' ||
        !lower ||
        item.value.toLowerCase().includes(lower) ||
        (item.label || '').toLowerCase().includes(lower),
    )
    .sort((left, right) => (right.count || 0) - (left.count || 0))
    .slice(0, 10)
}

function loadSuggestions() {
  if (timer !== null) {
    clearTimeout(timer)
  }

  if (!props.suggest || reachedMax.value) {
    close()

    return
  }

  timer = setTimeout(async () => {
    timer = null

    const list = await resolveSuggest(draft.value.trim())

    candidates.value = list
    activeIndex.value = -1
    open.value = list.length > 0
  }, props.debounce)
}

watch(draft, loadSuggestions)

function pick(value: string) {
  add(value)
  nextTick(() => inputRef.value?.focus())
}

function onBlur() {
  focused.value = false

  setTimeout(() => {
    if (!inputRef.value || document.activeElement !== inputRef.value) {
      close()
    }
  }, 120)
}

onBeforeUnmount(() => {
  if (timer !== null) {
    clearTimeout(timer)
  }
})

defineExpose({
  focus: () => inputRef.value?.focus(),
})
</script>

<template>
  <div ref="shellRef" class="ny-tag-input" :class="classes" @click="inputRef?.focus()">
    <span v-for="(tag, index) in model" :key="tag" class="ny-tag-input__tag">
      <span class="ny-tag-input__tag-text">{{ labelOf(tag) }}</span>

      <button
        class="ny-tag-input__remove"
        type="button"
        :disabled="disabled"
        :aria-label="`移除 ${labelOf(tag)}`"
        @click.stop="removeAt(index)"
      >
        <NyIcon name="close" :size="12" />
      </button>
    </span>

    <input
      ref="inputRef"
      v-model="draft"
      class="ny-tag-input__input"
      type="text"
      :placeholder="model.length === 0 ? placeholder : ''"
      :maxlength="maxlength"
      :disabled="disabled"
      :aria-label="placeholder || '标签输入'"
      @keydown="onKeydown"
      @focus="focused = true; loadSuggestions()"
      @blur="onBlur"
    />
  </div>

  <Teleport to="body">
    <transition name="ny-zoom" :duration="160">
      <div v-if="open" ref="panelRef" class="ny-pop ny-tag-input__panel" :style="style">
        <p class="ny-tag-input__panel-title">{{ suggestTitle }}</p>

        <button
          v-for="(item, index) in candidates"
          :key="item.value"
          class="ny-tag-input__option"
          :class="{ 'is-active': index === activeIndex }"
          type="button"
          @mousedown.prevent
          @click="pick(item.value)"
        >
          <span class="ny-tag-input__option-label">{{ item.label || item.value }}</span>
          <span v-if="item.desc" class="ny-tag-input__option-desc">{{ item.desc }}</span>
        </button>
      </div>
    </transition>
  </Teleport>
</template>
