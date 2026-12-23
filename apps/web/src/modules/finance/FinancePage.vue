<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { TRANSACTION_KINDS, type Transaction, type TransactionKind } from '@lifeos/contracts'
import { useFinanceData } from '@/core/finance/useFinanceData'
import { useFinanceStore } from '@/core/finance/finance.store'
import {
  KIND_LABEL,
  centsToAmountText,
  expensesByCategory,
  monthList,
  monthOf,
  parseAmountToCents,
  summaryOf,
} from '@/core/finance/finance.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { env } from '@/core/config/env'
import { todayIn } from '@/core/work/work.logic'
import { formatMoney } from '@/shared/lib/format'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { ruledListClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

/**
 * Finanças pessoais (ADR-054): lançamentos em centavos, resumo do mês e despesas por categoria. Sem
 * divisão entre pessoas nesta versão.
 */
useFinanceData()
const store = useFinanceStore()
const preferences = usePreferencesStore()
const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)
const today = computed(() => todayIn(timeZone.value))

const month = ref(monthOf(today.value))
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
const categories = computed(() => expensesByCategory(store.transactions, month.value))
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
  month.value = monthOf(date.value || today.value)
}

async function toggle(transaction: Transaction): Promise<void> {
  feedback.value = null
  const deleting = transaction.state === 'active'
  if (deleting && editing.value?.id === transaction.id) clearForm()
  const ok = await store.setState(transaction, deleting ? 'deleted' : 'active')
  feedback.value = ok
    ? deleting
      ? `${transaction.description} movido para a lixeira.`
      : `${transaction.description} restaurado.`
    : (store.actionError ?? null)
}
</script>

<template>
  <div class="space-y-10">
    <PageHeader
      title="Finanças"
      description="Lançamentos em centavos, só na sua conta. Divisão de despesas entre pessoas ainda não está disponível."
    />

    <div class="flex flex-wrap items-end gap-3">
      <div class="space-y-1">
        <label for="financas-mes" class="text-sm font-medium">Mês</label>
        <input id="financas-mes" v-model="month" type="month" :class="fieldClass" class="w-44" />
      </div>
    </div>

    <p v-if="store.error" role="alert" class="text-sm text-destructive">{{ store.error }}</p>

    <section aria-labelledby="financas-resumo-titulo" :class="sectionClass" class="space-y-3">
      <h2 id="financas-resumo-titulo" :class="sectionTitleClass">Resumo do mês</h2>
      <Skeleton v-if="!store.loaded && !store.error" label="Carregando resumo…" :count="1" />
      <dl v-else class="grid gap-x-8 gap-y-4 sm:grid-cols-3">
        <div>
          <dt class="text-xs text-muted-foreground">Receitas</dt>
          <dd class="font-display text-3xl font-bold tracking-tight">
            {{ money(summary.incomeCents) }}
          </dd>
        </div>
        <div>
          <dt class="text-xs text-muted-foreground">Despesas</dt>
          <dd class="font-display text-3xl font-bold tracking-tight">
            {{ money(summary.expenseCents) }}
          </dd>
        </div>
        <div>
          <dt class="text-xs text-muted-foreground">Saldo</dt>
          <dd class="font-display text-3xl font-bold tracking-tight">
            {{ money(summary.balanceCents) }}
          </dd>
        </div>
      </dl>
      <div v-if="categories.length" class="space-y-1 border-t border-border pt-3">
        <h3 class="text-sm font-medium">Despesas por categoria</h3>
        <ol class="space-y-1 text-sm">
          <li v-for="item in categories" :key="item.category" class="flex justify-between gap-2">
            <span>{{ item.category }}</span>
            <span class="text-muted-foreground">{{ money(item.cents) }}</span>
          </li>
        </ol>
      </div>
    </section>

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
          <label for="financas-valor" class="text-sm font-medium">Valor (R$)</label>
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
          <span class="flex items-center gap-3">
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
