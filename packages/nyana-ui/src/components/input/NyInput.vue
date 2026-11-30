<script setup lang="ts">
import { computed, ref, useId, useSlots, watch } from 'vue'

import NyField from '../field/NyField.vue'
import NyInputShell from './NyInputShell.vue'
import NyIcon from '../icon/NyIcon.vue'

import { useValidation } from '../../composables/useValidation'
import type { NySize, NyValidateResult, NyValidateTrigger, NyVariant } from '../../types'
import { countText, constraintHint, sanitizeText, validateText } from '../../utils/text'
import type { NyTextConstraint } from '../../utils/text'
import { resolvePattern } from '../../utils/pattern'

const model = defineModel<string>({ default: '' })

const props = withDefaults(
  defineProps<{
    type?: 'text' | 'password' | 'email' | 'search' | 'tel' | 'url'
    size?: NySize
    variant?: NyVariant
    placeholder?: string
    disabled?: boolean
    readonly?: boolean
    clearable?: boolean
    passwordToggle?: boolean
    showCount?: boolean
    label?: string
    hint?: string
    autoHint?: boolean
    required?: boolean
    trim?: boolean
    lowercase?: boolean
    uppercase?: boolean
    allowedChars?: RegExp
    denyChars?: RegExp
    minLength?: number
    maxLength?: number
    pattern?: string | RegExp
    patternFlags?: string
    patternMessage?: string
    validator?: (value: string) => string | null | undefined
    validateOn?: NyValidateTrigger
    autocomplete?: string
    name?: string
    controlId?: string
    // 输入时不更新 v-model, 回车、失焦或清空时才提交 (列表搜索框: 不必每敲一个字就查一次)
    lazy?: boolean
  }>(),
  {
    type: 'text',
    size: 'md',
    variant: 'outline',
    placeholder: '',
    disabled: false,
    readonly: false,
    clearable: false,
    passwordToggle: false,
    showCount: false,
    label: '',
    hint: '',
    autoHint: true,
    required: false,
    trim: false,
    lowercase: false,
    uppercase: false,
    allowedChars: undefined,
    denyChars: undefined,
    minLength: undefined,
    maxLength: undefined,
    pattern: undefined,
    patternFlags: '',
    patternMessage: '',
    validator: undefined,
    validateOn: 'blur',
    autocomplete: 'off',
    name: undefined,
    controlId: undefined,
    lazy: false,
  },
)

const emit = defineEmits<{
  (event: 'validate', result: NyValidateResult): void
  (event: 'input', value: string): void
  (event: 'enter', value: string): void
  (event: 'clear'): void
  (event: 'focus', payload: FocusEvent): void
  (event: 'blur', value: string): void
}>()

const slots = useSlots()
const inputRef = ref<HTMLInputElement | null>(null)
const revealed = ref(false)
const focused = ref(false)

const autoId = useId()
const controlId = computed(() => props.controlId || autoId)
const messageId = computed(() => `${controlId.value}-msg`)

const constraint = computed<NyTextConstraint>(() => ({
  required: props.required,
  minLength: props.minLength,
  maxLength: props.maxLength,
  trim: props.trim,
  lowercase: props.lowercase,
  uppercase: props.uppercase,
  allowedChars: props.allowedChars,
  denyChars: props.denyChars,
  pattern: resolvePattern(props.pattern, props.patternFlags),
  patternMessage: props.patternMessage || undefined,
  validator: props.validator,
}))

const { error, touched, validate, handleInput, handleBlur, reset } = useValidation(
  () => validateText(model.value, constraint.value),
  { trigger: () => props.validateOn, value: () => model.value },
)

const hintText = computed(() =>
  props.hint || (props.autoHint ? constraintHint(constraint.value) : ''),
)

const describedBy = computed(() =>
  error.value || hintText.value || slots.hint ? messageId.value : undefined,
)

const resolvedType = computed(() =>
  props.type === 'password' && revealed.value ? 'text' : props.type,
)

const showToggle = computed(() => props.passwordToggle && props.type === 'password')

// lazy 时输入框显示草稿, 提交时才写回 v-model
const draft = ref(model.value)
watch(model, (value) => {
  draft.value = value
})
const shown = computed(() => (props.lazy ? draft.value : model.value))

function commit() {
  if (!props.lazy) return
  const next = props.trim ? draft.value.trim() : draft.value
  draft.value = next
  if (next !== model.value) model.value = next
}

function onEnter() {
  commit()
  emit('enter', model.value)
}

function onInput(event: Event) {
  const target = event.target as HTMLInputElement
  const next = sanitizeText(target.value, constraint.value)

  if (next !== target.value) {
    target.value = next
  }

  if (props.lazy) {
    draft.value = next
    emit('input', next)
    return
  }

  model.value = next
  handleInput()
  emit('input', next)
}

function onFocus(event: FocusEvent) {
  focused.value = true
  emit('focus', event)
}

function onBlur() {
  focused.value = false
  commit()

  if (props.trim) {
    model.value = model.value.trim()
  }

  handleBlur()
  emit('blur', model.value)
  emit('validate', validate())
}

function clear() {
  draft.value = ''
  model.value = ''
  emit('clear')
}

function focus() {
  inputRef.value?.focus()
}

defineExpose({ focus, clear, validate, reset, inputRef, error, touched, value: model })
</script>

<template>
  <NyField
    :label="label"
    :hint="hintText"
    :error="error"
    :required="required"
    :size="size"
    :disabled="disabled"
    :control-id="controlId"
    :message-id="messageId"
  >
    <template v-if="$slots.label" #label>
      <slot name="label" />
    </template>

    <template v-if="$slots.hint" #hint>
      <slot name="hint" />
    </template>

    <template v-if="showCount" #extra>
      {{ countText(shown, maxLength) }}
    </template>

    <NyInputShell
      :size="size"
      :variant="variant"
      :disabled="disabled"
      :readonly="readonly"
      :invalid="!!error"
      :focused="focused"
      :clearable="clearable"
      :has-value="!!shown"
      @clear="clear"
    >
      <template v-if="$slots.prefix" #prefix>
        <slot name="prefix" />
      </template>

      <input
        :id="controlId"
        ref="inputRef"
        class="ny-shell__control"
        :type="resolvedType"
        :value="shown"
        :placeholder="placeholder"
        :disabled="disabled"
        :readonly="readonly"
        :name="name"
        :autocomplete="autocomplete"
        :aria-label="label ? undefined : placeholder || undefined"
        :aria-invalid="!!error"
        :aria-describedby="describedBy"
        @input="onInput"
        @focus="onFocus"
        @blur="onBlur"
        @keyup.enter="onEnter"
      />

      <template #suffix>
        <button
          v-if="showToggle"
          class="ny-input__toggle"
          type="button"
          tabindex="-1"
          :title="revealed ? '隐藏内容' : '显示内容'"
          @click="revealed = !revealed"
        >
          <NyIcon :name="revealed ? 'eye-off' : 'eye'" :size="15" />
        </button>

        <slot name="suffix" />
      </template>
    </NyInputShell>
  </NyField>
</template>
