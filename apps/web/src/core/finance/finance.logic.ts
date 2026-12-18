import type { Transaction, TransactionKind } from '@lifeos/contracts'

/**
 * Finanças pessoais (ADR-054). Funções puras sobre centavos inteiros: nenhum cálculo usa ponto flutuante
 * para somar valores; a conversão para texto acontece só na exibição.
 */

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export const KIND_LABEL: Record<TransactionKind, string> = {
  receita: 'Receita',
  despesa: 'Despesa',
}

/** Centavos como moeda brasileira, por exemplo 124950 vira R$ 1.249,50. */
export function formatCents(cents: number): string {
  return BRL.format(cents / 100)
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
  let incomeCents = 0
  let expenseCents = 0
  const list = activeIn(transactions, month)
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

/** Despesas do mês somadas por categoria, da maior para a menor (empate: ordem alfabética). */
export function expensesByCategory(
  transactions: readonly Transaction[],
  month: string,
  limit = 5,
): CategoryTotal[] {
  const totals = new Map<string, number>()
  for (const transaction of activeIn(transactions, month)) {
    if (transaction.kind !== 'despesa') continue
    totals.set(
      transaction.category,
      (totals.get(transaction.category) ?? 0) + transaction.amountCents,
    )
  }
  return [...totals]
    .map(([category, cents]) => ({ category, cents }))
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
