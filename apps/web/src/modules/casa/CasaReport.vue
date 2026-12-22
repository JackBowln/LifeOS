<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  CASA_CATEGORIES,
  CASA_MAX_CENTS,
  type CasaBudget,
  type CasaCategory,
  type UserPreferences,
} from '@lifeos/contracts'
import { useCasaStore } from '@/core/casa/casa.store'
import {
  CATEGORY_LABEL,
  buildReport,
  budgetUsage,
  categoryLabel,
  periodLabel,
  reportPeriods,
  type BudgetUsage,
} from '@/core/casa/casa.report'
import { centsToAmountText, parseAmountToCents } from '@/core/finance/finance.logic'
import { formatMoney } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import CasaBars from './CasaBars.vue'

const props = defineProps<{
  uid: string
  /** Mês atual, AAAA-MM. */
  thisMonth: string
  currencies: readonly string[]
  defaultCurrency: string
  locale: UserPreferences['locale']
  canEdit: boolean
}>()

const casa = useCasaStore()
const period = ref(props.thisMonth)
const currency = ref(props.defaultCurrency)
const periods = computed(() => reportPeriods(casa.purchases, props.thisMonth))
// O mês escolhido some da lista se a última compra dele for excluída.
watch(periods, (list) => {
  if (!list.includes(period.value)) period.value = props.thisMonth
})

const money = (cents: number) => formatMoney(cents, currency.value, props.locale)
const nameOf = (id: string) => casa.peopleById.get(id)?.name ?? 'Pessoa removida'

const report = computed(() =>
  buildReport(casa.purchases, casa.groups ?? [], period.value, currency.value),
)
const people = computed(() =>
  report.value.people
    .map((row) => ({ ...row, name: nameOf(row.personId) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
)
const categoryRows = computed(() =>
  report.value.categories.map(({ key, cents }) => ({
    id: key ?? 'none',
    label: categoryLabel(key),
    cents,
    value: money(cents),
  })),
)
const MAX_MONTHS = 12
const monthRows = computed(() =>
  report.value.months.slice(-MAX_MONTHS).map(({ key, cents }) => ({
    id: key,
    label: periodLabel(key, props.locale),
    cents,
    value: money(cents),
  })),
)

// ---------- Orçamentos ----------

/** O limite é mensal: fora de um mês, mostra o atual. */
const budgetMonth = computed(() => (period.value.length === 7 ? period.value : props.thisMonth))
const usage = computed(() =>
  budgetUsage(casa.purchases, casa.budgets ?? [], budgetMonth.value).filter(
    ({ budget }) => budget.currency === currency.value,
  ),
)
function usageText({ budget, spentCents, state }: BudgetUsage): string {
  if (state === 'over') return `Passou ${money(spentCents - budget.cents)} do limite`
  const left = `restam ${money(budget.cents - spentCents)}`
  return state === 'near' ? `Perto do limite: ${left}` : left[0]!.toUpperCase() + left.slice(1)
}

const category = ref<CasaCategory>('groceries')
const amount = ref('')
const busy = ref(false)
const message = ref('')
const problem = ref('')

// Escolher uma categoria que já tem limite mostra o valor atual, para alterar.
const current = computed(() =>
  casa.budgets?.find(
    (budget) =>
      budget.active && budget.category === category.value && budget.currency === currency.value,
  ),
)
watch(
  () => [category.value, currency.value, current.value?.cents],
  () => {
    amount.value = current.value ? centsToAmountText(current.value.cents) : ''
  },
  { immediate: true },
)

async function write(
  fields: Pick<CasaBudget, 'category' | 'currency' | 'cents' | 'active'>,
  success: string,
): Promise<void> {
  if (busy.value) return
  busy.value = true
  message.value = ''
  problem.value = ''
  try {
    await casa.saveBudget(fields, props.uid)
    message.value = success
  } catch {
    problem.value =
      'Não foi possível salvar. O orçamento pode ter mudado em outro aparelho: confira e tente de novo.'
  } finally {
    busy.value = false
  }
}

async function save(): Promise<void> {
  const cents = parseAmountToCents(amount.value)
  if (cents === null || cents < 1 || cents > CASA_MAX_CENTS) {
    message.value = ''
    problem.value = 'Informe o limite por mês, como 400 ou 400,50.'
    return
  }
  await write(
    { category: category.value, currency: currency.value, cents, active: true },
    `Orçamento de ${CATEGORY_LABEL[category.value]} salvo.`,
  )
}

async function remove({ category: kind, currency: code, cents }: CasaBudget): Promise<void> {
  await write(
    { category: kind, currency: code, cents, active: false },
    `Orçamento de ${CATEGORY_LABEL[kind]} removido.`,
  )
}
</script>

<template>
  <div class="space-y-6">
    <section
      aria-labelledby="casa-relatorio"
      class="space-y-6 rounded-lg border border-border bg-card p-5"
    >
      <h2 id="casa-relatorio" class="text-base font-semibold">Relatório de gastos</h2>
      <div class="flex flex-wrap gap-3">
        <div class="space-y-1">
          <label for="casa-relatorio-periodo" class="text-sm font-medium">Período</label>
          <select id="casa-relatorio-periodo" v-model="period" :class="fieldClass" class="w-56">
            <option v-for="value in periods" :key="value" :value="value">
              {{ periodLabel(value, locale) }}
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label for="casa-relatorio-moeda" class="text-sm font-medium">Moeda</label>
          <select id="casa-relatorio-moeda" v-model="currency" :class="fieldClass" class="w-28">
            <option v-for="code in currencies" :key="code" :value="code">{{ code }}</option>
          </select>
        </div>
      </div>

      <p v-if="!report.count" class="text-sm text-muted-foreground">
        Nenhuma compra em {{ currency }} neste período.
      </p>
      <template v-else>
        <p>
          <span class="block text-2xl font-semibold" data-testid="casa-relatorio-total">{{
            money(report.totalCents)
          }}</span>
          <span class="text-sm text-muted-foreground">
            em {{ report.count === 1 ? '1 compra' : `${report.count} compras` }}. Acertos entre
            pessoas não entram.
          </span>
        </p>

        <div class="space-y-2">
          <h3 class="text-sm font-medium">Por categoria</h3>
          <CasaBars :rows="categoryRows" />
        </div>

        <div v-if="monthRows.length > 1" class="space-y-2">
          <h3 class="text-sm font-medium">Por mês</h3>
          <p v-if="report.months.length > MAX_MONTHS" class="text-xs text-muted-foreground">
            Os {{ MAX_MONTHS }} meses mais recentes do período.
          </p>
          <CasaBars :rows="monthRows" />
        </div>

        <table class="w-full text-sm">
          <caption class="pb-1 text-left font-medium">
            Por pessoa
          </caption>
          <thead class="text-muted-foreground">
            <tr class="border-b border-border">
              <th scope="col" class="py-2 text-left font-normal">Pessoa</th>
              <th scope="col" class="py-2 pl-3 text-right font-normal">Pagou</th>
              <th scope="col" class="py-2 pl-3 text-right font-normal">Parte na divisão</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border">
            <tr v-for="row in people" :key="row.personId">
              <th scope="row" class="py-2 text-left font-normal wrap-anywhere">{{ row.name }}</th>
              <td class="py-2 pl-3 text-right tabular-nums">{{ money(row.paidCents) }}</td>
              <td class="py-2 pl-3 text-right tabular-nums">{{ money(row.shareCents) }}</td>
            </tr>
          </tbody>
        </table>

        <div v-if="report.groups.length" class="space-y-1">
          <table class="w-full text-sm">
            <caption class="pb-1 text-left font-medium">
              Por casal e grupo
            </caption>
            <thead class="text-muted-foreground">
              <tr class="border-b border-border">
                <th scope="col" class="py-2 text-left font-normal">Casal ou grupo</th>
                <th scope="col" class="py-2 pl-3 text-right font-normal">Compras só dele</th>
                <th scope="col" class="py-2 pl-3 text-right font-normal">Parte dos membros</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">
              <tr v-for="row in report.groups" :key="row.group.id">
                <th scope="row" class="py-2 text-left font-normal wrap-anywhere">
                  {{ row.group.name }}
                </th>
                <td class="py-2 pl-3 text-right tabular-nums">{{ money(row.ownCents) }}</td>
                <td class="py-2 pl-3 text-right tabular-nums">{{ money(row.shareCents) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="text-xs text-muted-foreground">
            A parte dos membros soma tudo o que coube a eles, inclusive nas compras da casa toda.
          </p>
        </div>
      </template>
    </section>

    <section
      aria-labelledby="casa-orcamentos"
      class="space-y-4 rounded-lg border border-border bg-card p-5"
    >
      <h2 id="casa-orcamentos" class="text-base font-semibold">
        Orçamentos de {{ periodLabel(budgetMonth, locale) }}
      </h2>
      <p v-if="!casa.budgets" class="text-sm text-muted-foreground">
        Os orçamentos não estão disponíveis agora.
      </p>
      <template v-else>
        <form v-if="canEdit" class="space-y-3" @submit.prevent="save">
          <fieldset :disabled="busy" class="flex flex-wrap items-end gap-3">
            <legend class="sr-only">Limite por mês</legend>
            <div class="space-y-1">
              <label for="casa-orcamento-categoria" class="text-sm font-medium">Categoria</label>
              <select
                id="casa-orcamento-categoria"
                v-model="category"
                :class="fieldClass"
                class="w-56"
              >
                <option v-for="kind in CASA_CATEGORIES" :key="kind" :value="kind">
                  {{ CATEGORY_LABEL[kind] }}
                </option>
              </select>
            </div>
            <div class="space-y-1">
              <label for="casa-orcamento-valor" class="text-sm font-medium"
                >Limite por mês ({{ currency }})</label
              >
              <input
                id="casa-orcamento-valor"
                v-model="amount"
                inputmode="decimal"
                :class="fieldClass"
                class="w-40"
              />
            </div>
          </fieldset>
          <Button type="submit" :busy="busy">Salvar orçamento</Button>
        </form>
        <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
        <p v-if="message" role="status" class="text-sm text-muted-foreground">{{ message }}</p>
        <ul v-if="usage.length" class="space-y-4 text-sm">
          <li v-for="entry in usage" :key="entry.budget.id" class="space-y-1">
            <p class="flex flex-wrap justify-between gap-x-3">
              <span class="font-medium">{{ CATEGORY_LABEL[entry.budget.category] }}</span>
              <span class="tabular-nums">
                {{ money(entry.spentCents) }} de {{ money(entry.budget.cents) }} ({{
                  entry.percent
                }}%)
              </span>
            </p>
            <div aria-hidden="true" class="h-2 rounded-r-sm bg-muted">
              <div
                class="h-full rounded-r-sm forced-colors:bg-[CanvasText]"
                :class="entry.state === 'over' ? 'bg-destructive' : 'bg-primary'"
                :style="{ width: `${Math.min(100, Math.max(0, entry.percent))}%` }"
              />
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span
                :class="{
                  'text-destructive': entry.state === 'over',
                  'font-medium': entry.state === 'near',
                  'text-muted-foreground': entry.state === 'ok',
                }"
                >{{ usageText(entry) }}</span
              >
              <Button
                v-if="canEdit"
                variant="ghost"
                size="sm"
                :disabled="busy"
                :aria-label="`Remover orçamento de ${CATEGORY_LABEL[entry.budget.category]}`"
                @click="remove(entry.budget)"
              >
                Remover
              </Button>
            </div>
          </li>
        </ul>
        <p v-else class="text-sm text-muted-foreground">Nenhum orçamento em {{ currency }}.</p>
      </template>
    </section>
  </div>
</template>
