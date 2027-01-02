import { describe, expect, it } from 'vitest'
import type { FinanceBudget, Transaction, TransactionKind } from '@lifeos/contracts'
import {
  centsToAmountText,
  expensesByCategory,
  expensesByMonth,
  financeBudgetUsage,
  limitText,
  monthList,
  parseAmountToCents,
  summaryOf,
  dueFrom,
  followingDue,
  recurringTransactionId,
} from './finance.logic'

function tx(
  id: string,
  kind: TransactionKind,
  amountCents: number,
  date: string,
  category = 'Geral',
  overrides: Partial<Transaction> = {},
): Transaction {
  return {
    id,
    ownerId: 'alice',
    state: 'active',
    createdBy: 'alice',
    updatedBy: 'alice',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    version: 0,
    schemaVersion: 1,
    kind,
    amountCents,
    date,
    category,
    description: id,
    searchKey: id,
    deletedAt: null,
    ...overrides,
  }
}

describe('texto do valor ao editar', () => {
  it('mostra o valor no formato digitado e volta ao mesmo número de centavos', () => {
    expect(centsToAmountText(125050)).toBe('1250,50')
    expect(centsToAmountText(5)).toBe('0,05')
    for (const cents of [5, 100, 125050, 100_000_000_000]) {
      expect(parseAmountToCents(centsToAmountText(cents))).toBe(cents)
    }
  })
})

describe('parseAmountToCents', () => {
  it('lê vírgula decimal com ponto de milhar', () => {
    expect(parseAmountToCents('1.234,56')).toBe(123456)
    expect(parseAmountToCents('12,5')).toBe(1250)
    expect(parseAmountToCents('0,99')).toBe(99)
  })

  it('lê ponto decimal sem milhar e aceita o prefixo R$', () => {
    expect(parseAmountToCents('1234.5')).toBe(123450)
    expect(parseAmountToCents('R$ 20,00')).toBe(2000)
    expect(parseAmountToCents('  7 ')).toBe(700)
  })

  it('recusa texto que não é valor', () => {
    expect(parseAmountToCents('')).toBeNull()
    expect(parseAmountToCents('abc')).toBeNull()
    expect(parseAmountToCents('1,234')).toBeNull()
    expect(parseAmountToCents('12,345')).toBeNull()
    expect(parseAmountToCents('1.234')).toBeNull()
  })
})

describe('summaryOf', () => {
  it('soma receitas e despesas do mês em centavos e calcula o saldo', () => {
    const list = [
      tx('salario', 'receita', 150000, '2026-12-05'),
      tx('aluguel', 'despesa', 25050, '2026-12-10'),
      tx('mercado', 'despesa', 10099, '2026-12-11'),
      tx('outro-mes', 'receita', 99999, '2026-11-30'),
    ]
    expect(summaryOf(list, '2026-12')).toEqual({
      incomeCents: 150000,
      expenseCents: 35149,
      balanceCents: 114851,
      count: 3,
    })
  })

  it('lixeira não entra no resumo', () => {
    const list = [tx('x', 'receita', 5000, '2026-12-01', 'Geral', { state: 'deleted' })]
    expect(summaryOf(list, '2026-12').incomeCents).toBe(0)
  })
})

describe('expensesByCategory', () => {
  it('soma despesas por categoria, da maior para a menor, e ignora receitas', () => {
    const list = [
      tx('a', 'despesa', 10000, '2026-12-01', 'Mercado'),
      tx('b', 'despesa', 25000, '2026-12-02', 'Moradia'),
      tx('c', 'despesa', 5000, '2026-12-03', 'Mercado'),
      tx('d', 'receita', 90000, '2026-12-04', 'Moradia'),
    ]
    expect(expensesByCategory(list, '2026-12')).toEqual([
      { category: 'Moradia', cents: 25000 },
      { category: 'Mercado', cents: 15000 },
    ])
  })
})

describe('gráficos e orçamentos (LIFE-38)', () => {
  it('maiúsculas e acentos não separam categorias', () => {
    const list = [
      tx('a', 'despesa', 100, '2026-12-01', 'Alimentação'),
      tx('b', 'despesa', 200, '2026-12-02', 'alimentacao'),
    ]
    expect(expensesByCategory(list, '2026-12')).toEqual([{ category: 'Alimentação', cents: 300 }])
  })

  it('despesas por mês atravessam o ano e mostram meses sem gasto', () => {
    const list = [
      tx('a', 'despesa', 100, '2026-11-30'),
      tx('b', 'despesa', 200, '2027-01-02'),
      tx('c', 'receita', 900, '2027-01-03'),
    ]
    expect(expensesByMonth(list, '2027-01', 3)).toEqual([
      { month: '2026-11', cents: 100 },
      { month: '2026-12', cents: 0 },
      { month: '2027-01', cents: 200 },
    ])
  })

  const budget = (category: string, limitCents: number, state = 'active') =>
    ({
      id: category,
      category,
      searchKey: category.toLowerCase(),
      limitCents,
      state,
    }) as FinanceBudget

  it.each([
    [1251, 'ok', 79, 'Restam 251'],
    [1250, 'near', 80, 'Perto do limite: restam 250'],
    [1000, 'near', 100, 'Perto do limite: restam 0'],
    [999, 'over', 100, 'Passou 1 do limite'],
  ])('limite de %i com 1000 gastos: %s', (limit, state, percent, text) => {
    const list = [tx('a', 'despesa', 1000, '2026-12-01', 'LAZER')]
    expect(financeBudgetUsage(list, [budget('Lazer', limit)], '2026-12')).toMatchObject([
      { spentCents: 1000, state, percent },
    ])
    expect(limitText(1000, limit, String)).toBe(text)
  })

  it('orçamento removido, receita e outro mês não contam', () => {
    const list = [
      tx('a', 'receita', 1000, '2026-12-01', 'Lazer'),
      tx('b', 'despesa', 1000, '2026-11-01', 'Lazer'),
    ]
    const budgets = [budget('Lazer', 500), budget('Casa', 500, 'deleted')]
    expect(financeBudgetUsage(list, budgets, '2026-12')).toMatchObject([{ spentCents: 0 }])
  })
})

describe('monthList', () => {
  it('separa a visão ativa da lixeira e ordena do mais recente', () => {
    const list = [
      tx('antigo', 'despesa', 100, '2026-12-01'),
      tx('novo', 'despesa', 100, '2026-12-20'),
      tx('apagado', 'despesa', 100, '2026-12-10', 'Geral', { state: 'deleted' }),
    ]
    expect(monthList(list, '2026-12', 'active').map((t) => t.id)).toEqual(['novo', 'antigo'])
    expect(monthList(list, '2026-12', 'deleted').map((t) => t.id)).toEqual(['apagado'])
  })
})

describe('despesas recorrentes (LIFE-70)', () => {
  const schedule = (nextDue: string, everyMonths: 1 | 2 | 3 | 6 | 12 = 1, dueDay = 31) => ({
    nextDue,
    everyMonths,
    dueDay,
  })

  it('o dia 31 cai no fim do mês curto e volta ao 31', () => {
    expect(followingDue(schedule('2027-01-31'))).toBe('2027-02-28')
    expect(followingDue(schedule('2027-02-28'))).toBe('2027-03-31')
    expect(followingDue(schedule('2028-01-31'))).toBe('2028-02-29')
  })

  it('vira o ano e respeita o intervalo', () => {
    expect(followingDue(schedule('2026-12-05', 1, 5))).toBe('2027-01-05')
    expect(followingDue(schedule('2026-11-05', 3, 5))).toBe('2027-02-05')
    expect(followingDue(schedule('2028-02-29', 12, 29))).toBe('2029-02-28')
  })

  it('ao retomar, pula o que passou e mantém o que vence hoje', () => {
    expect(dueFrom(schedule('2026-10-10', 1, 10), '2027-01-02')).toBe('2027-01-10')
    expect(dueFrom(schedule('2026-10-10', 1, 10), '2027-01-10')).toBe('2027-01-10')
    expect(dueFrom(schedule('2027-03-10', 1, 10), '2027-01-02')).toBe('2027-03-10')
  })

  it('mudar o dia dentro do mês não cria outro lançamento', () => {
    expect(recurringTransactionId({ id: 'a', nextDue: '2027-01-05' })).toBe(
      recurringTransactionId({ id: 'a', nextDue: '2027-01-20' }),
    )
  })
})
