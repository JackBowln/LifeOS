<script setup lang="ts">
import { computed, ref } from 'vue'
import { periodLabel } from '@/core/casa/casa.report'
import { useFinanceStore } from '@/core/finance/finance.store'
import { financeBudgetUsage, limitText, parseAmountToCents } from '@/core/finance/finance.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useToastStore } from '@/core/ui/toast.store'
import { formatMoney } from '@/shared/lib/format'
import { useFormLock } from '@/shared/lib/useFormLock'
import Button from '@/shared/ui/Button.vue'
import LimitList from '@/shared/ui/LimitList.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { emptyClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

/** Limite mensal por categoria e quanto dele já foi gasto no mês escolhido (ADR-126). */
const props = defineProps<{ month: string; categoryListId: string }>()

const store = useFinanceStore()
const toast = useToastStore()
const preferences = usePreferencesStore()
const { locked, whileLocked } = useFormLock()

const category = ref('')
const amount = ref('')
const message = ref<string | null>(null)
const problem = ref<string | null>(null)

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
  message.value = null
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
  message.value = `Orçamento de ${name} salvo.`
  category.value = ''
  amount.value = ''
}

async function remove(id: string): Promise<void> {
  message.value = null
  problem.value = null
  const budget = usage.value.find((entry) => entry.budget.id === id)?.budget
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
    <h2 id="financas-orcamentos-titulo" :class="sectionTitleClass">
      Orçamentos de {{ periodLabel(month, preferences.prefs.locale) }}
    </h2>
    <p v-if="store.budgetsError" role="alert" class="text-sm text-destructive">
      Os orçamentos não estão disponíveis agora.
    </p>
    <template v-else-if="store.budgets">
      <LimitList
        v-if="rows.length"
        :rows="rows"
        can-remove
        :disabled="store.isBusy"
        @remove="remove"
      />
      <p v-else :class="emptyClass">Nenhum orçamento ainda.</p>
      <form novalidate @submit.prevent="whileLocked(save)">
        <fieldset
          :disabled="locked"
          class="grid min-w-0 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        >
          <legend class="sr-only">Limite por mês de uma categoria</legend>
          <div class="space-y-1">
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
              class="w-full"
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
              placeholder="0,00"
              :class="fieldClass"
              class="w-full"
            />
          </div>
          <Button type="submit" variant="outline" class="justify-self-start"
            >Salvar orçamento</Button
          >
        </fieldset>
      </form>
      <p class="text-xs text-muted-foreground">
        O limite vale para todos os meses. Para mudar, salve a mesma categoria com outro valor.
      </p>
      <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
      <p v-if="message" role="status" class="text-sm text-muted-foreground">{{ message }}</p>
    </template>
  </section>
</template>
