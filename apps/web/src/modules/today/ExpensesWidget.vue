<script setup lang="ts">
import { computed, ref } from 'vue'
import { Eye, EyeOff } from 'lucide-vue-next'
import { useFinanceStore } from '@/core/finance/finance.store'
import { expensesByCategory, summaryOf } from '@/core/finance/finance.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { formatMoney } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'

/** Despesas do mês (AAAA-MM). Em espaço compartilhado, os valores só entram na tela a pedido. */
const props = defineProps<{ month: string }>()
const finance = useFinanceStore()
const preferences = usePreferencesStore()
const spaces = useSpacesStore()

const summary = computed(() => summaryOf(finance.transactions, props.month))
const categories = computed(() => expensesByCategory(finance.transactions, props.month, 3))

/** Espaço em que a pessoa pediu para ver: trocar de espaço ou sair do Hoje volta a mascarar. */
const revealedIn = ref<string | null>(null)
// Espaço ainda desconhecido conta como compartilhado: na dúvida, mascara.
const isPrivate = computed(() => spaces.activeSpace?.type === 'personal')
const revealed = computed(
  () => revealedIn.value !== null && revealedIn.value === spaces.activeSpace?.id,
)
const showValues = computed(() => isPrivate.value || revealed.value)

function toggle(): void {
  revealedIn.value = revealed.value ? null : (spaces.activeSpace?.id ?? null)
}

function money(cents: number): string {
  return formatMoney(cents, preferences.prefs.currency, preferences.prefs.locale)
}
</script>

<template>
  <p v-if="finance.error" role="alert" class="text-sm text-destructive">{{ finance.error }}</p>
  <Skeleton v-else-if="!finance.loaded" label="Carregando despesas…" block-class="h-8" />
  <template v-else>
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="font-display text-3xl font-bold tracking-tight" data-testid="despesas-total">
        <template v-if="showValues">{{ money(summary.expenseCents) }}</template>
        <template v-else>
          <span aria-hidden="true">••••</span>
          <span class="sr-only">Valor oculto</span>
        </template>
      </p>
      <Button v-if="!isPrivate" variant="outline" size="sm" @click="toggle">
        <EyeOff v-if="revealed" class="size-4" aria-hidden="true" />
        <Eye v-else class="size-4" aria-hidden="true" />
        {{ revealed ? 'Ocultar valores' : 'Mostrar valores' }}
      </Button>
    </div>
    <p v-if="!showValues" class="text-xs text-muted-foreground">
      Valores ocultos porque o espaço ativo é compartilhado.
    </p>
    <p v-else-if="categories.length === 0" class="text-sm text-muted-foreground">
      Nenhuma despesa neste mês.
    </p>
    <ul v-else aria-label="Maiores categorias" class="divide-y divide-border text-sm">
      <li v-for="item in categories" :key="item.category" class="flex justify-between gap-2 py-2">
        <span class="min-w-0 break-words">{{ item.category }}</span>
        <span class="shrink-0 text-muted-foreground tabular-nums">{{ money(item.cents) }}</span>
      </li>
    </ul>
  </template>
</template>
