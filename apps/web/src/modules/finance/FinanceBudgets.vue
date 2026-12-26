<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import type { FinanceBudget } from '@lifeos/contracts'
import { periodLabel } from '@/core/casa/casa.report'
import { useFinanceStore } from '@/core/finance/finance.store'
import {
  centsToAmountText,
  financeBudgetUsage,
  limitText,
  parseAmountToCents,
} from '@/core/finance/finance.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import { formatMoney } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import LimitList from '@/shared/ui/LimitList.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { emptyClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

/** Limite mensal por categoria e quanto dele já foi gasto no mês escolhido (ADR-126). */
const props = defineProps<{ month: string; categoryListId: string }>()

const store = useFinanceStore()
const toast = useToastStore()
const preferences = usePreferencesStore()

const category = ref('')
const amount = ref('')
const problem = ref<string | null>(null)
const editing = shallowRef<FinanceBudget | null>(null)
const { open, dirty, dismiss, show, offline } = useDraftSheet(() => [category.value, amount.value])

function write(budget: FinanceBudget | null = null): void {
  editing.value = budget
  category.value = budget?.category ?? ''
  amount.value = budget ? centsToAmountText(budget.limitCents) : ''
  problem.value = null
  show()
}
const budgetOf = (id: string) => usage.value.find((entry) => entry.budget.id === id)?.budget

const money = (cents: number) =>
  formatMoney(cents, preferences.prefs.currency, preferences.prefs.locale)

const usage = computed(() =>
  financeBudgetUsage(store.transactions, store.budgets ?? [], props.month),
)
const rows = computed(() =>
  usage.value.map(({ budget, spentCents, percent, state }) => ({
    id: budget.id,
    label: budget.category,
    value: `${money(spentCents)} de ${money(budget.limitCents)}`,
    percent,
    state,
    note: limitText(spentCents, budget.limitCents, money),
  })),
)

async function save(): Promise<void> {
  problem.value = null
  const limitCents = parseAmountToCents(amount.value)
  if (limitCents === null) {
    problem.value = 'Informe o limite por mês, como 400 ou 400,50.'
    return
  }
  const name = category.value.trim()
  if (!(await store.saveBudget({ category: name, limitCents }))) {
    problem.value = store.actionError
    return
  }
  open.value = false
  toast.show({ text: `Orçamento de ${name} salvo.` })
}

async function remove(id: string): Promise<void> {
  const budget = budgetOf(id)
  if (!budget) return
  await toast.removeWithUndo(budget, {
    store,
    list: () => store.budgets ?? [],
    remove: () => store.removeBudget(budget),
    // Salvar de novo a mesma categoria traz de volta o orçamento removido.
    restore: ({ category, limitCents }) => store.saveBudget({ category, limitCents }),
    removed: `Orçamento de ${budget.category} removido.`,
    restored: `Orçamento de ${budget.category} de volta.`,
  })
}
</script>

<template>
  <section aria-labelledby="financas-orcamentos-titulo" :class="sectionClass" class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="financas-orcamentos-titulo" :class="sectionTitleClass">
        Orçamentos de {{ periodLabel(month, preferences.prefs.locale) }}
      </h2>
      <Button
        v-if="store.budgets"
        variant="outline"
        size="sm"
        :disabled="!store.ready"
        @click="write()"
        >Novo orçamento</Button
      >
    </div>
    <p v-if="store.budgetsError" role="alert" class="text-sm text-destructive">
      Os orçamentos não estão disponíveis agora.
    </p>
    <template v-else-if="store.budgets">
      <LimitList
        v-if="rows.length"
        :rows="rows"
        can-remove
        can-edit
        :disabled="store.isBusy"
        @edit="(id) => write(budgetOf(id))"
        @remove="remove"
      />
      <p v-else :class="emptyClass">Nenhum orçamento ainda.</p>
    </template>

    <FormSheet
      :open="open"
      :title="editing ? 'Editar orçamento' : 'Novo orçamento'"
      submit-label="Salvar orçamento"
      :dirty="dirty"
      :busy="store.isBusy"
      :disabled="!store.ready"
      :offline="offline"
      :error="problem"
      @dismiss="dismiss"
      @submit="save"
    >
      <p v-if="editing" class="text-sm font-medium">{{ editing.category }}</p>
      <div v-else class="space-y-1">
        <label for="financas-orcamento-categoria" class="text-sm font-medium">
          Categoria do orçamento
        </label>
        <input
          id="financas-orcamento-categoria"
          v-model="category"
          type="text"
          maxlength="40"
          :list="categoryListId"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="financas-orcamento-limite" class="text-sm font-medium">
          Limite por mês ({{ preferences.prefs.currency }})
        </label>
        <input
          id="financas-orcamento-limite"
          v-model="amount"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          placeholder="0,00"
          :class="fieldClass"
        />
      </div>
      <p class="text-xs text-muted-foreground">
        O limite vale para todos os meses.<template v-if="!editing">
          Se a categoria já tiver um orçamento, este fica no lugar.</template
        >
      </p>
    </FormSheet>
  </section>
</template>
