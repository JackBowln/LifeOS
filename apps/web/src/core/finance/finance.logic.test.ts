import { describe, expect, it } from 'vitest'
import type { Transaction, TransactionKind } from '@lifeos/contracts'
import {
  centsToAmountText,
  expensesByCategory,
  monthList,
  parseAmountToCents,
  summaryOf,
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
