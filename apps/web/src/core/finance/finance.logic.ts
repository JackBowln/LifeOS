import {
  searchKeyOf,
  type FinanceBudget,
  type RecurringExpense,
  type Transaction,
  type TransactionKind,
} from '@lifeos/contracts'
import { civilDate, monthOf as monthRefOf, shiftMonth } from '@/core/work/calendar.logic'

/**
 * Finanças pessoais (ADR-054). Funções puras sobre centavos inteiros: nenhum cálculo usa ponto flutuante
 * para somar valores; a conversão para texto acontece só na exibição.
 */

export const KIND_LABEL: Record<TransactionKind, string> = {
  receita: 'Receita',
  despesa: 'Despesa',
}

/**
 * Lê um valor digitado em reais e devolve centavos inteiros. Aceita vírgula decimal com ponto de milhar
 * (1.234,56) ou ponto decimal sem milhar (1234.56). Devolve nulo quando o texto não é um valor.
 */
export function parseAmountToCents(text: string): number | null {
  const raw = text.trim().replace(/\s/g, '').replace(/^R\$/i, '')
  if (raw === '') return null
  let normalized: string
  if (raw.includes(',')) {
    if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(raw)) return null
    normalized = raw.replace(/\./g, '').replace(',', '.')
  } else {
    if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null
    normalized = raw
  }
  const [whole = '0', fraction = ''] = normalized.split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return Number.isSafeInteger(cents) ? cents : null
}

/** Valor em centavos no formato digitado (1250,50), para preencher o formulário ao editar. */
export function centsToAmountText(cents: number): string {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`
}

/** Mês civil de uma data AAAA-MM-DD, no formato AAAA-MM. */
export function monthOf(date: string): string {
  return date.slice(0, 7)
}

/** Lançamentos ativos do mês informado. */
function activeIn(transactions: readonly Transaction[], month: string): Transaction[] {
  return transactions.filter(
    (transaction) => transaction.state === 'active' && monthOf(transaction.date) === month,
  )
}

export interface MonthSummary {
  incomeCents: number
  expenseCents: number
  balanceCents: number
  count: number
}

/** Receitas, despesas e saldo de um mês. Lixeira e outros meses não entram. */
export function summaryOf(transactions: readonly Transaction[], month: string): MonthSummary {
  return totalsOf(activeIn(transactions, month))
}

/** O mesmo resumo entre duas datas civis, com as duas pontas: uma semana pode cruzar dois meses. */
export function summaryBetween(
  transactions: readonly Transaction[],
  from: string,
  to: string,
): MonthSummary {
  return totalsOf(
    transactions.filter(({ state, date }) => state === 'active' && date >= from && date <= to),
  )
}

function totalsOf(list: readonly Transaction[]): MonthSummary {
  let incomeCents = 0
  let expenseCents = 0
  for (const transaction of list) {
    if (transaction.kind === 'receita') incomeCents += transaction.amountCents
    else expenseCents += transaction.amountCents
  }
  return {
    incomeCents,
    expenseCents,
    balanceCents: incomeCents - expenseCents,
    count: list.length,
  }
}

export interface CategoryTotal {
  category: string
  cents: number
}

/**
 * Despesas do mês somadas por categoria, da maior para a menor (empate: ordem alfabética). Maiúsculas e
 * acentos não separam categorias (ADR-126): vale a grafia do primeiro lançamento encontrado.
 */
export function expensesByCategory(
  transactions: readonly Transaction[],
  month: string,
  limit = Infinity,
): CategoryTotal[] {
  const totals = new Map<string, CategoryTotal>()
  for (const transaction of activeIn(transactions, month)) {
    if (transaction.kind !== 'despesa') continue
    const key = searchKeyOf(transaction.category)
    const total = totals.get(key)
    if (total) total.cents += transaction.amountCents
    else totals.set(key, { category: transaction.category, cents: transaction.amountCents })
  }
  return [...totals.values()]
    .sort((a, b) => b.cents - a.cents || a.category.localeCompare(b.category, 'pt-BR'))
    .slice(0, limit)
}

/** Lançamentos de um mês na visão pedida, do mais recente para o mais antigo. */
export function monthList(
  transactions: readonly Transaction[],
  month: string,
  view: 'active' | 'deleted',
): Transaction[] {
  return transactions
    .filter((transaction) => transaction.state === view && monthOf(transaction.date) === month)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
}

/** Total de despesas de cada um dos `count` meses que terminam em `month`, do mais antigo ao mais novo. */
export function expensesByMonth(
  transactions: readonly Transaction[],
  month: string,
  count: number,
): { month: string; cents: number }[] {
  return Array.from({ length: count }, (_, index) => {
    const ref = shiftMonth(monthRefOf(`${month}-01`), index - count + 1)
    const key = monthOf(civilDate(ref.year, ref.month, 1))
    return { month: key, cents: summaryOf(transactions, key).expenseCents }
  })
}

/** A partir desta parte do limite, o orçamento avisa que está perto do fim. */
const BUDGET_WARN_PERCENT = 80

export interface LimitUsage {
  percent: number
  state: 'ok' | 'near' | 'over'
}

export function limitUsage(spentCents: number, limitCents: number): LimitUsage {
  return {
    percent: Math.floor((spentCents * 100) / limitCents),
    state:
      spentCents > limitCents
        ? 'over'
        : spentCents * 100 >= limitCents * BUDGET_WARN_PERCENT
          ? 'near'
          : 'ok',
  }
}

/** Situação do limite por extenso, para o aviso nunca depender só da cor da barra. */
export function limitText(
  spentCents: number,
  limitCents: number,
  money: (cents: number) => string,
): string {
  const { state } = limitUsage(spentCents, limitCents)
  if (state === 'over') return `Passou ${money(spentCents - limitCents)} do limite`
  const left = money(limitCents - spentCents)
  return state === 'near' ? `Perto do limite: restam ${left}` : `Restam ${left}`
}

export interface FinanceBudgetUsage extends LimitUsage {
  budget: FinanceBudget
  spentCents: number
}

/**
 * Quanto de cada orçamento ativo foi gasto no mês, em ordem alfabética.
 * shortcut: o limite de hoje vale também para os meses passados; guardar um limite por mês se for
 * preciso comparar com o que valia na época.
 */
export function financeBudgetUsage(
  transactions: readonly Transaction[],
  budgets: readonly FinanceBudget[],
  month: string,
): FinanceBudgetUsage[] {
  const spent = new Map(
    expensesByCategory(transactions, month).map((item) => [searchKeyOf(item.category), item.cents]),
  )
  return budgets
    .filter((budget) => budget.state === 'active')
    .map((budget) => {
      const spentCents = spent.get(budget.searchKey) ?? 0
      return { budget, spentCents, ...limitUsage(spentCents, budget.limitCents) }
    })
    .sort((a, b) => a.budget.category.localeCompare(b.budget.category, 'pt-BR'))
}

/** Id estável da categoria: dois aparelhos nunca criam dois orçamentos para a mesma. */
export async function financeBudgetId(category: string): Promise<string> {
  const bytes = new TextEncoder().encode(searchKeyOf(category))
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

// ---------- Despesas recorrentes (ADR-167) ----------

export const RECURRING_LABEL: Record<RecurringExpense['everyMonths'], string> = {
  1: 'Mensal',
  2: 'A cada 2 meses',
  3: 'Trimestral',
  6: 'Semestral',
  12: 'Anual',
}

type Schedule = Pick<RecurringExpense, 'nextDue' | 'dueDay' | 'everyMonths'>

/** Vencimento seguinte, no dia escolhido ou no último dia de um mês mais curto. */
export function followingDue({ nextDue, dueDay, everyMonths }: Schedule): string {
  const { year, month } = shiftMonth(monthRefOf(nextDue), everyMonths)
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return civilDate(year, month, Math.min(dueDay, lastDay))
}

/** Ao retomar, os meses da pausa não são cobrados: vale o primeiro vencimento de hoje em diante. */
export function dueFrom(expense: Schedule, today: string): string {
  let nextDue = expense.nextDue
  while (nextDue < today) nextDue = followingDue({ ...expense, nextDue })
  return nextDue
}

/** Um lançamento por despesa e mês de vencimento: o mesmo id em qualquer aparelho. */
export function recurringTransactionId(expense: Pick<RecurringExpense, 'id' | 'nextDue'>): string {
  return `recorrente-${expense.id}-${monthOf(expense.nextDue)}`
}

const STATUS_ORDER = { active: 0, paused: 1, ended: 2 }

/** Ativas pelo vencimento mais próximo; depois as pausadas e as encerradas. */
export function sortRecurring(expenses: readonly RecurringExpense[]): RecurringExpense[] {
  return [...expenses].sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      a.nextDue.localeCompare(b.nextDue) ||
      a.description.localeCompare(b.description, 'pt-BR'),
  )
}
