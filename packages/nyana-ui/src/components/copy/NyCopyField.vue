<script setup lang="ts">
import NyCopyButton from './NyCopyButton.vue'

withDefaults(
  defineProps<{
    value: string
    // large: 大号等宽字, 用于游戏连接地址这种页面上最重要的一串文字
    large?: boolean
    copyLabel?: string
    // 放不下时换行显示全文 (ID、密钥这类必须看全的值), 默认单行省略
    wrap?: boolean
  }>(),
  {
    large: true,
    copyLabel: '复制',
    wrap: false,
  },
)
</script>

<template>
  <div class="ny-copy-field" :class="{ 'ny-copy-field--large': large, 'ny-copy-field--wrap': wrap }">
    <code :title="value">{{ value }}</code>
    <NyCopyButton :text="value" :label="copyLabel" type="primary" />
  </div>
</template>
