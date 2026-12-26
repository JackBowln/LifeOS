<script setup lang="ts">
import Button from './Button.vue'

/** Orçamentos com o gasto, o limite e a situação por escrito: a barra só repete o texto. */
export interface LimitRow {
  id: string
  label: string
  /** Gasto e limite já formatados, como "R$ 50,00 de R$ 100,00". */
  value: string
  percent: number
  state: 'ok' | 'near' | 'over'
  note: string
}

defineProps<{ rows: LimitRow[]; canRemove: boolean; canEdit?: boolean; disabled: boolean }>()
defineEmits<{ remove: [id: string]; edit: [id: string] }>()
</script>

<template>
  <ul class="space-y-4 text-sm">
    <li v-for="row in rows" :key="row.id" class="space-y-1">
      <p class="flex flex-wrap justify-between gap-x-3">
        <span class="min-w-0 font-medium wrap-anywhere">{{ row.label }}</span>
        <span class="tabular-nums">{{ row.value }} ({{ row.percent }}%)</span>
      </p>
      <div aria-hidden="true" class="h-2 rounded-r-sm bg-muted">
        <div
          class="h-full rounded-r-sm forced-colors:bg-[CanvasText]"
          :class="row.state === 'over' ? 'bg-destructive' : 'bg-primary'"
          :style="{ width: `${Math.min(100, Math.max(0, row.percent))}%` }"
        />
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span
          :class="{
            'text-destructive': row.state === 'over',
            'font-medium': row.state === 'near',
            'text-muted-foreground': row.state === 'ok',
          }"
          >{{ row.note }}</span
        >
        <span v-if="canEdit || canRemove" class="flex flex-wrap gap-1">
          <Button
            v-if="canEdit"
            variant="ghost"
            size="sm"
            :disabled="disabled"
            :aria-label="`Editar orçamento de ${row.label}`"
            @click="$emit('edit', row.id)"
          >
            Editar
          </Button>
          <Button
            v-if="canRemove"
            variant="ghost"
            size="sm"
            :disabled="disabled"
            :aria-label="`Remover orçamento de ${row.label}`"
            @click="$emit('remove', row.id)"
          >
            Remover
          </Button>
        </span>
      </div>
    </li>
  </ul>
</template>
