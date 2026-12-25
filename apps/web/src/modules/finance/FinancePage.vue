<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { TRANSACTION_KINDS, type Transaction, type TransactionKind } from '@lifeos/contracts'
import { periodLabel } from '@/core/casa/casa.report'
import { useFinanceData } from '@/core/finance/useFinanceData'
import { useFinanceStore } from '@/core/finance/finance.store'
import {
  KIND_LABEL,
  centsToAmountText,
  expensesByCategory,
  expensesByMonth,
  monthList,
  monthOf,
  parseAmountToCents,
  summaryOf,
} from '@/core/finance/finance.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { env } from '@/core/config/env'
import { todayIn } from '@/core/work/work.logic'
import { useConfirmStore } from '@/core/ui/confirm.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useCreateLink } from '@/core/ui/useRecordLink'
import { formatMoney } from '@/shared/lib/format'
import PageHeader from '@/shared/ui/PageHeader.vue'
import BarList from '@/shared/ui/BarList.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { ruledListClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import FinanceBudgets from './FinanceBudgets.vue'

/**
 * Finanças pessoais (ADR-054, ADR-126): lançamentos em centavos, resumo do mês, gráficos de despesas e
 * orçamentos por categoria. Sem divisão entre pessoas nesta versão.
 */
useFinanceData()
const store = useFinanceStore()
const toast = useToastStore()
const confirm = useConfirmStore()
const preferences = usePreferencesStore()
const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)
const today = computed(() => todayIn(timeZone.value))

const MONTHS = 6
const CATEGORY_LIST_ID = 'financas-categorias'

const monthField = ref(monthOf(today.value))
/** Limpar o campo volta ao mês atual. */
const month = computed(() => monthField.value || monthOf(today.value))
const view = ref<'active' | 'deleted'>('active')
const feedback = ref<string | null>(null)
const formError = ref<string | null>(null)

const kind = ref<TransactionKind>('despesa')
const amount = ref('')
const date = ref(today.value)
const category = ref('')
const description = ref('')
/** Lançamento aberto para edição; null quando o formulário registra um novo. */
const editing = ref<Transaction | null>(null)
const amountInput = ref<HTMLInputElement | null>(null)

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

function clearForm(): void {
  amount.value = ''
  category.value = ''
  description.value = ''
  editing.value = null
}

async function startEdit(transaction: Transaction): Promise<void> {
  feedback.value = null
  formError.value = null
  editing.value = transaction
  kind.value = transaction.kind
  amount.value = centsToAmountText(transaction.amountCents)
  date.value = transaction.date
  category.value = transaction.category
  description.value = transaction.description
  await nextTick()
  amountInput.value?.focus()
}

useCreateLink(
  // O resumo e os orçamentos ficam acima do formulário: ao chegar, empurrariam o campo para fora.
  () => !!store.error || (store.loaded && !!(store.budgets || store.budgetsError)),
  async () => {
    if (editing.value) {
      const discard = await confirm.ask({
        title: 'Descartar a edição do lançamento?',
        text: 'O que você mudou nele não foi salvo e será perdido.',
        action: 'Descartar edição',
        destructive: true,
      })
      if (!discard) return null
      clearForm()
    }
    return 'financas-valor'
  },
)

async function submit(): Promise<void> {
  feedback.value = null
  formError.value = null
  const cents = parseAmountToCents(amount.value)
  if (cents === null) {
    formError.value = 'Informe o valor, por exemplo 25,90.'
    return
  }
  const input = {
    kind: kind.value,
    amountCents: cents,
    date: date.value || today.value,
    category: category.value,
    description: description.value,
  }
  const target = editing.value
  const ok = target
    ? await store.updateTransaction(target, input)
    : await store.createTransaction(input)
  if (!ok) {
    formError.value = store.actionError
    return
  }
  feedback.value = target ? 'Lançamento atualizado.' : 'Lançamento registrado.'
  clearForm()
  // Mantém o mês do lançamento visível, para que a pessoa veja o que acabou de gravar.
  monthField.value = monthOf(date.value || today.value)
}

async function toggle(transaction: Transaction): Promise<void> {
  feedback.value = null
  if (transaction.state === 'active') {
    if (editing.value?.id === transaction.id) clearForm()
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
  const ok = await store.setState(transaction, 'active')
  feedback.value = ok ? `${transaction.description} restaurado.` : store.actionError
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Finanças"
      description="Lançamentos em centavos, só na sua conta. Divisão de despesas entre pessoas ainda não está disponível."
    />

    <div class="flex flex-wrap items-end gap-3">
      <div class="space-y-1">
        <label for="financas-mes" class="text-sm font-medium">Mês</label>
        <input
          id="financas-mes"
          v-model="monthField"
          type="month"
          :class="fieldClass"
          class="w-44"
        />
      </div>
    </div>

    <p v-if="store.error" role="alert" class="text-sm text-destructive">{{ store.error }}</p>

    <section aria-labelledby="financas-resumo-titulo" :class="sectionClass" class="space-y-3">
      <h2 id="financas-resumo-titulo" :class="sectionTitleClass">Resumo do mês</h2>
      <Skeleton v-if="!store.loaded && !store.error" label="Carregando resumo…" :count="1" />
      <dl v-else class="grid gap-x-8 gap-y-4 sm:grid-cols-3">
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

    <FinanceBudgets :month="month" :category-list-id="CATEGORY_LIST_ID" />

    <section aria-labelledby="financas-novo-titulo" :class="sectionClass" class="space-y-3">
      <h2 id="financas-novo-titulo" :class="sectionTitleClass">
        {{ editing ? 'Editar lançamento' : 'Novo lançamento' }}
      </h2>
      <form class="grid gap-3 sm:grid-cols-2" novalidate @submit.prevent="submit">
        <div class="space-y-1">
          <label for="financas-tipo" class="text-sm font-medium">Tipo</label>
          <select id="financas-tipo" v-model="kind" :class="fieldClass" class="w-full">
            <option v-for="option in TRANSACTION_KINDS" :key="option" :value="option">
              {{ KIND_LABEL[option] }}
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label for="financas-valor" class="text-sm font-medium"
            >Valor ({{ preferences.prefs.currency }})</label
          >
          <input
            id="financas-valor"
            ref="amountInput"
            v-model="amount"
            type="text"
            inputmode="decimal"
            placeholder="0,00"
            :class="fieldClass"
            class="w-full"
          />
        </div>
        <div class="space-y-1">
          <label for="financas-data" class="text-sm font-medium">Data</label>
          <input id="financas-data" v-model="date" type="date" :class="fieldClass" class="w-full" />
        </div>
        <div class="space-y-1">
          <label for="financas-categoria" class="text-sm font-medium">Categoria</label>
          <input
            id="financas-categoria"
            v-model="category"
            type="text"
            maxlength="40"
            :list="CATEGORY_LIST_ID"
            :class="fieldClass"
            class="w-full"
          />
        </div>
        <div class="space-y-1 sm:col-span-2">
          <label for="financas-descricao" class="text-sm font-medium">Descrição</label>
          <input
            id="financas-descricao"
            v-model="description"
            type="text"
            maxlength="200"
            :class="fieldClass"
            class="w-full"
          />
        </div>
        <div class="flex flex-wrap gap-2 sm:col-span-2">
          <Button type="submit" size="sm" :busy="store.isBusy" :disabled="!store.ready">
            {{ editing ? 'Salvar alterações' : 'Registrar lançamento' }}
          </Button>
          <Button
            v-if="editing"
            type="button"
            variant="outline"
            size="sm"
            :disabled="store.isBusy"
            @click="clearForm"
          >
            Cancelar edição
          </Button>
        </div>
      </form>
      <datalist :id="CATEGORY_LIST_ID">
        <option v-for="name in knownCategories" :key="name" :value="name" />
      </datalist>
      <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
      <p v-if="feedback" role="status" class="text-sm text-muted-foreground">{{ feedback }}</p>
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
              @click="startEdit(transaction)"
            >
              Editar
            </Button>
            <Button
              variant="ghost"
              size="sm"
              :disabled="store.isBusy"
              :aria-label="
                transaction.state === 'active'
                  ? `Mover para lixeira: ${transaction.description}`
                  : `Restaurar: ${transaction.description}`
              "
              @click="toggle(transaction)"
            >
              {{ transaction.state === 'active' ? 'Mover para lixeira' : 'Restaurar' }}
            </Button>
          </span>
        </li>
      </ul>
      <p v-else class="text-sm text-muted-foreground">
        {{ view === 'active' ? 'Nenhum lançamento neste mês.' : 'A lixeira deste mês está vazia.' }}
      </p>
    </section>
  </div>
</template>
