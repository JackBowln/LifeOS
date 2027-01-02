<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { FileUp, Plus, Trash2 } from 'lucide-vue-next'
import type { Transaction } from '@lifeos/contracts'
import { periodLabel } from '@/core/casa/casa.report'
import { useFinanceData } from '@/core/finance/useFinanceData'
import { useFinanceStore } from '@/core/finance/finance.store'
import {
  KIND_LABEL,
  expensesByCategory,
  expensesByMonth,
  monthList,
  monthOf,
  summaryOf,
} from '@/core/finance/finance.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { env } from '@/core/config/env'
import { todayIn } from '@/core/work/work.logic'
import { useToastStore } from '@/core/ui/toast.store'
import { useCreateLink } from '@/core/ui/useRecordLink'
import { formatMoney } from '@/shared/lib/format'
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import BarList from '@/shared/ui/BarList.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import FinanceBudgets from './FinanceBudgets.vue'
import RecurringExpenses from './RecurringExpenses.vue'
import TransactionImport from './TransactionImport.vue'
import TransactionSheet from './TransactionSheet.vue'

/**
 * Finanças pessoais (ADR-054, ADR-126): lançamentos em centavos, resumo do mês, gráficos de despesas e
 * orçamentos por categoria. Sem divisão entre pessoas nesta versão.
 */
useFinanceData()
const store = useFinanceStore()
const toast = useToastStore()
const preferences = usePreferencesStore()
const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)
const today = computed(() => todayIn(timeZone.value))

const MONTHS = 6
const CATEGORY_LIST_ID = 'financas-categorias'

const monthField = ref(monthOf(today.value))
/** Limpar o campo volta ao mês atual. */
const month = computed(() => monthField.value || monthOf(today.value))
const view = ref<'active' | 'deleted'>('active')
const listError = ref<string | null>(null)
const sheet = useTemplateRef('sheet')
const importer = useTemplateRef('importer')

/** Valores no formato da conta: moeda e idioma escolhidos em Configurações. */
function money(cents: number): string {
  return formatMoney(cents, preferences.prefs.currency, preferences.prefs.locale)
}

const summary = computed(() => summaryOf(store.transactions, month.value))
const categoryRows = computed(() =>
  expensesByCategory(store.transactions, month.value).map(({ category: label, cents }) => ({
    id: label,
    label,
    cents,
    value: money(cents),
  })),
)
const monthRows = computed(() =>
  expensesByMonth(store.transactions, month.value, MONTHS).map(({ month: key, cents }) => ({
    id: key,
    label: periodLabel(key, preferences.prefs.locale),
    cents,
    value: money(cents),
  })),
)
/** Categorias já usadas, para sugerir a mesma grafia nos dois formulários. */
const knownCategories = computed(() =>
  [
    ...new Set([
      ...store.transactions.filter((item) => item.state === 'active').map((item) => item.category),
      ...(store.recurring ?? []).map((item) => item.category),
      ...(store.budgets ?? [])
        .filter((item) => item.state === 'active')
        .map((item) => item.category),
    ]),
  ].sort((a, b) => a.localeCompare(b, 'pt-BR')),
)
const list = computed(() => monthList(store.transactions, month.value, view.value))

/** Data civil AAAA-MM-DD exibida como DD/MM. */
function dayText(value: string): string {
  return `${value.slice(8)}/${value.slice(5, 7)}`
}

function signedText(transaction: Transaction): string {
  const sign = transaction.kind === 'receita' ? '+' : '−'
  return `${sign} ${money(transaction.amountCents)}`
}

useCreateLink(
  () => store.ready,
  async () => {
    // Vindo de outra tela, os dados já estão prontos antes de a folha existir.
    await nextTick()
    return (await sheet.value?.open()) ? 'financas-valor' : null
  },
)

/** Mantém o mês do lançamento visível, para que a pessoa veja o que acabou de gravar. */
function onSaved(date: string): void {
  view.value = 'active'
  monthField.value = monthOf(date)
}

async function toggle(transaction: Transaction): Promise<void> {
  listError.value = null
  if (transaction.state === 'active') {
    await toast.removeWithUndo(transaction, {
      store,
      list: () => store.transactions,
      remove: () => store.setState(transaction, 'deleted'),
      restore: (latest) => store.setState(latest, 'active'),
      removed: `${transaction.description} movido para a lixeira.`,
      restored: `${transaction.description} restaurado.`,
    })
    return
  }
  if (await store.setState(transaction, 'active'))
    toast.show({ text: `${transaction.description} restaurado.` })
  else listError.value = store.actionError
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Finanças"
      description="Lançamentos em centavos, só na sua conta. Divisão de despesas entre pessoas ainda não está disponível."
    >
      <template #actions>
        <Button
          variant="outline"
          size="sm"
          :disabled="!store.ready || !store.loaded"
          @click="importer?.open()"
        >
          <FileUp class="size-4" aria-hidden="true" />Importar extrato
        </Button>
        <Button size="sm" :disabled="!store.ready" @click="sheet?.open()">
          <Plus class="size-4" aria-hidden="true" />Novo lançamento
        </Button>
      </template>
    </PageHeader>

    <div class="flex items-center gap-3">
      <label for="financas-mes" class="text-sm font-medium">Mês</label>
      <input id="financas-mes" v-model="monthField" type="month" :class="fieldClass" class="w-44" />
    </div>

    <p v-if="store.error" role="alert" class="text-sm text-destructive">{{ store.error }}</p>

    <section aria-labelledby="financas-resumo-titulo" :class="sectionClass" class="space-y-3">
      <h2 id="financas-resumo-titulo" :class="sectionTitleClass">Resumo do mês</h2>
      <Skeleton v-if="!store.loaded && !store.error" label="Carregando resumo…" :count="1" />
      <dl
        v-else
        class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-x-8 gap-y-4 wrap-anywhere"
      >
        <div>
          <dt class="text-xs text-muted-foreground">Receitas</dt>
          <dd class="text-3xl font-bold tracking-tight">
            {{ money(summary.incomeCents) }}
          </dd>
        </div>
        <div>
          <dt class="text-xs text-muted-foreground">Despesas</dt>
          <dd class="text-3xl font-bold tracking-tight">
            {{ money(summary.expenseCents) }}
          </dd>
        </div>
        <div>
          <dt class="text-xs text-muted-foreground">Saldo</dt>
          <dd class="text-3xl font-bold tracking-tight">
            {{ money(summary.balanceCents) }}
          </dd>
        </div>
      </dl>
      <div
        v-if="monthRows.some((row) => row.cents > 0)"
        class="grid gap-x-10 gap-y-6 border-t border-border pt-4 md:grid-cols-2"
      >
        <div class="min-w-0 space-y-3">
          <h3 class="text-sm font-medium">Despesas por categoria</h3>
          <BarList v-if="categoryRows.length" :rows="categoryRows" />
          <p v-else class="text-sm text-muted-foreground">Nenhuma despesa neste mês.</p>
        </div>
        <div class="min-w-0 space-y-3">
          <h3 class="text-sm font-medium">Despesas nos últimos {{ MONTHS }} meses</h3>
          <BarList :rows="monthRows" />
        </div>
      </div>
    </section>

    <section aria-labelledby="financas-lista-titulo" :class="sectionClass" class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="financas-lista-titulo" :class="sectionTitleClass">Lançamentos do mês</h2>
        <div class="space-y-1">
          <label for="financas-visao" class="sr-only">Visão</label>
          <select id="financas-visao" v-model="view" :class="fieldClass">
            <option value="active">Ativos</option>
            <option value="deleted">Lixeira</option>
          </select>
        </div>
      </div>
      <p v-if="listError" role="alert" class="text-sm text-destructive">{{ listError }}</p>
      <Skeleton v-if="!store.loaded && !store.error" label="Carregando lançamentos…" />
      <ul v-else-if="list.length" :class="ruledListClass" class="text-sm">
        <li
          v-for="transaction in list"
          :key="transaction.id"
          class="flex flex-wrap items-center justify-between gap-2 py-2"
        >
          <span>
            <span class="font-medium">{{ transaction.description }}</span>
            <span class="block text-xs text-muted-foreground">
              {{ dayText(transaction.date) }} · {{ transaction.category }} ·
              {{ KIND_LABEL[transaction.kind] }}
            </span>
          </span>
          <span class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{{ signedText(transaction) }}</span>
            <Button
              v-if="transaction.state === 'active'"
              variant="ghost"
              size="sm"
              :disabled="store.isBusy"
              :aria-label="`Editar: ${transaction.description}`"
              @click="sheet?.open(transaction)"
            >
              Editar
            </Button>
            <ActionMenu
              v-if="transaction.state === 'active'"
              :label="`Mais ações de ${transaction.description}`"
              :disabled="store.isBusy"
              :items="[
                { label: 'Mover para lixeira', icon: Trash2, run: () => toggle(transaction) },
              ]"
            />
            <Button
              v-else
              variant="ghost"
              size="sm"
              :disabled="store.isBusy"
              :aria-label="`Restaurar: ${transaction.description}`"
              @click="toggle(transaction)"
            >
              Restaurar
            </Button>
          </span>
        </li>
      </ul>
      <p v-else-if="!store.error" :class="emptyClass">
        {{
          view === 'active'
            ? 'Nenhum lançamento neste mês. Toque em Novo lançamento.'
            : 'A lixeira deste mês está vazia.'
        }}
      </p>
    </section>

    <RecurringExpenses :category-list-id="CATEGORY_LIST_ID" @saved="onSaved" />

    <FinanceBudgets :month="month" :category-list-id="CATEGORY_LIST_ID" />

    <datalist :id="CATEGORY_LIST_ID">
      <option v-for="name in knownCategories" :key="name" :value="name" />
    </datalist>
    <TransactionImport
      ref="importer"
      :category-list-id="CATEGORY_LIST_ID"
      :money="money"
      @saved="onSaved"
    />
    <TransactionSheet ref="sheet" :category-list-id="CATEGORY_LIST_ID" @saved="onSaved" />
  </div>
</template>
