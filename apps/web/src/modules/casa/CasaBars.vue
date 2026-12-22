<script setup lang="ts">
import { computed } from 'vue'

/** Barras com o nome e o valor escritos: a barra só repete o que o texto já diz. */
const props = defineProps<{ rows: { id: string; label: string; cents: number; value: string }[] }>()

const max = computed(() => Math.max(1, ...props.rows.map(({ cents }) => cents)))
</script>

<template>
  <ul class="space-y-3 text-sm">
    <li v-for="row in rows" :key="row.id" class="space-y-1">
      <p class="flex justify-between gap-3">
        <span class="min-w-0 wrap-anywhere">{{ row.label }}</span>
        <span class="tabular-nums">{{ row.value }}</span>
      </p>
      <div aria-hidden="true" class="h-2 rounded-r-sm bg-muted">
        <div
          class="h-full rounded-r-sm bg-primary forced-colors:bg-[CanvasText]"
          :style="{ width: `${(Math.max(0, row.cents) / max) * 100}%` }"
        />
      </div>
    </li>
  </ul>
</template>
