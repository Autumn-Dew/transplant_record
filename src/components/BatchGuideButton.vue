<template>
  <button type="button" @click="downloadBatchGuide"
    title="下载给 Agent 的批量制作指南，适用于价格一览和每日汇报">批量指南</button>
</template>

<script setup>
import { buildBatchGuide } from '@/data/skin-batch-guide.js'
import { downloadBlob } from '@/utils/clipboard.js'

function downloadBatchGuide() {
  const json = JSON.stringify(buildBatchGuide(), null, 2)
  downloadBlob(new Blob([json], { type: 'application/json' }), '皮肤批量制作指南 · 价格一览与每日汇报.json')
}
</script>
