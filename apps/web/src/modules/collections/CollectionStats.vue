<script setup lang="ts">
import { computed } from 'vue'
import type { CollectionField, Item } from '@lifeos/contracts'
import { collectionStats } from '@/core/organization/collection-stats'
import { emptyClass } from '@/shared/ui/section.variants'

/** Resumo dos itens à vista: busca e filtros da coleção valem aqui (ADR-115). */
const props = defineProps<{ items: Item[]; fields: CollectionField[] }>()
const stats = computed(() => collectionStats(props.items, props.fields))

// Sem separador de milhar: o campo de número também guarda anos.
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2, useGrouping: false })
const civil = (date: string) => date.split('-').reverse().join('/')
const share = (count: number) => Math.round((count / props.items.length) * 100)
</script>

<template>
  <section aria-label="Estatísticas da coleção" class="space-y-6">
    <p class="text-sm text-muted-foreground">
      {{ items.length === 1 ? '1 item' : `${items.length} itens` }}, com a busca e os filtros
      atuais.
    </p>
    <p v-if="stats.length === 0" :class="emptyClass">
      As contas usam campos de número, data, lista e sim ou não. Esta coleção ainda não tem nenhum.
    </p>
    <div v-else class="grid gap-x-8 gap-y-6 sm:grid-cols-2">
      <section
        v-for="entry in stats"
        :key="entry.field.key"
        :aria-labelledby="`resumo-${entry.field.key}`"
        class="min-w-0 space-y-2 border-t border-border pt-3 text-sm"
      >
        <h3 :id="`resumo-${entry.field.key}`" class="break-words font-semibold">
          {{ entry.field.label }}
        </h3>
        <p v-if="entry.kind === 'empty'" class="text-muted-foreground">
          Nenhum item com este campo preenchido.
        </p>
        <ul v-else-if="entry.kind === 'counts'" class="space-y-2">
          <li v-for="row in entry.counts" :key="row.label" class="space-y-1">
            <p class="flex justify-between gap-3">
              <span class="min-w-0 break-words">{{ row.label }}</span>
              <span class="shrink-0 tabular-nums">{{ row.count }} ({{ share(row.count) }}%)</span>
            </p>
            <div aria-hidden="true" class="h-1.5 rounded-sm bg-muted">
              <div
                class="h-full rounded-sm bg-primary"
                :style="{ width: `${(row.count / items.length) * 100}%` }"
              />
            </div>
          </li>
        </ul>
        <dl v-else class="grid grid-cols-2 gap-x-4 gap-y-2">
          <template v-if="entry.kind === 'number'">
            <div>
              <dt class="text-xs text-muted-foreground">Soma</dt>
              <dd class="tabular-nums">{{ number.format(entry.sum) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted-foreground">Média</dt>
              <dd class="tabular-nums">{{ number.format(entry.mean) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted-foreground">Menor</dt>
              <dd class="tabular-nums">{{ number.format(entry.min) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted-foreground">Maior</dt>
              <dd class="tabular-nums">{{ number.format(entry.max) }}</dd>
            </div>
          </template>
          <template v-else>
            <div>
              <dt class="text-xs text-muted-foreground">Mais antiga</dt>
              <dd class="tabular-nums">{{ civil(entry.first) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-muted-foreground">Mais recente</dt>
              <dd class="tabular-nums">{{ civil(entry.last) }}</dd>
            </div>
          </template>
        </dl>
        <p
          v-if="entry.missing > 0 && (entry.kind === 'number' || entry.kind === 'date')"
          class="text-xs text-muted-foreground"
        >
          Sem valor: {{ entry.missing }}. Ficam fora da conta.
        </p>
      </section>
    </div>
  </section>
</template>
