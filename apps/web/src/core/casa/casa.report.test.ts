import { describe, expect, it } from 'vitest'
import {
  CASA_CATEGORIES,
  CasaBudgetSchema,
  type CasaBudget,
  type CasaGroup,
  type CasaPurchase,
} from '@lifeos/contracts'
import { budgetUsage, buildReport, periodLabel, reportPeriods } from './casa.report'

const at = '2026-12-01T00:00:00.000Z'
const meta = {
  workspaceId: 'ws1',
  active: true,
  schemaVersion: 1 as const,
  createdBy: 'alice',
  updatedBy: 'alice',
  createdAt: at,
  updatedAt: at,
  version: 0,
}
type Spent = Parameters<typeof buildReport>[0][number]
const buy = (date: string, totalCents: number, over: Partial<CasaPurchase> = {}): Spent => ({
  date,
  currency: 'EUR',
  totalCents,
  payerId: 'ana',
  shares: { ana: totalCents / 2, bruno: totalCents / 2 },
  ...over,
})
const couple: CasaGroup = {
  ...meta,
  id: 'ab',
  name: 'Casal AB',
  kind: 'couple',
  memberIds: ['ana', 'bruno'],
}
const budget = (cents: number): CasaBudget => ({
  ...meta,
  id: 'EUR-groceries',
  category: 'groceries',
  currency: 'EUR',
  cents,
})

const purchases = [
  buy('2026-12-10', 1000, { category: 'groceries', groupId: 'ab' }),
  buy('2026-12-11', 600, {
    category: 'bills',
    payers: [
      { personId: 'bruno', cents: 400 },
      { personId: 'carla', cents: 200 },
    ],
    shares: { ana: 200, bruno: 200, carla: 200 },
  }),
  buy('2026-10-05', 400),
  buy('2026-12-12', 9900, { currency: 'BRL' }),
]

describe('relatório da Casa', () => {
  it('soma por pessoa, casal e categoria só no período e na moeda', () => {
    const report = buildReport(purchases, [couple], '2026-12', 'EUR')
    expect(report).toMatchObject({ count: 2, totalCents: 1600 })
    expect(report.people).toEqual([
      { personId: 'ana', paidCents: 1000, shareCents: 700 },
      { personId: 'bruno', paidCents: 400, shareCents: 700 },
      { personId: 'carla', paidCents: 200, shareCents: 200 },
    ])
    expect(report.groups).toEqual([{ group: couple, ownCents: 1000, shareCents: 1400 }])
    expect(report.categories).toEqual([
      { key: 'groceries', cents: 1000 },
      { key: 'bills', cents: 600 },
    ])
  })

  it('no ano, mostra o mês sem compra como zero e junta o que não tem categoria', () => {
    const report = buildReport(purchases, [], '2026', 'EUR')
    expect(report.months).toEqual([
      { key: '2026-10', cents: 400 },
      { key: '2026-11', cents: 0 },
      { key: '2026-12', cents: 1600 },
    ])
    expect(report.categories.at(-1)).toEqual({ key: undefined, cents: 400 })
  })

  it('devolução diminui o total e o que a pessoa pagou', () => {
    const back = buy('2026-12-13', -200, { category: 'groceries' })
    const report = buildReport([...purchases, back], [], '2026-12', 'EUR')
    expect(report.totalCents).toBe(1400)
    expect(report.people[0]).toEqual({ personId: 'ana', paidCents: 800, shareCents: 600 })
  })

  it('oferece meses, anos e tudo', () => {
    const periods = reportPeriods(purchases, '2027-01')
    expect(periods).toEqual(['2027-01', '2026-12', '2026-10', '2027', '2026', ''])
    expect(periods.map((period) => periodLabel(period, 'pt-BR'))).toEqual([
      'janeiro de 2027',
      'dezembro de 2026',
      'outubro de 2026',
      'Ano de 2027',
      'Ano de 2026',
      'Todo o período',
    ])
  })
})

describe('orçamentos da Casa', () => {
  it.each([
    [1251, 'ok', 79],
    [1250, 'near', 80],
    [1000, 'near', 100],
    [999, 'over', 100],
  ])('limite de %i com 1000 gastos: %s', (cents, state, percent) => {
    expect(budgetUsage(purchases, [budget(cents)], '2026-12')).toMatchObject([
      { spentCents: 1000, state, percent },
    ])
  })

  it('ignora outros meses e orçamento removido', () => {
    expect(budgetUsage(purchases, [budget(1000)], '2026-10')[0]?.spentCents).toBe(0)
    expect(budgetUsage(purchases, [{ ...budget(1000), active: false }], '2026-12')).toEqual([])
  })

  it('o id do orçamento é o par moeda e categoria', () => {
    for (const category of CASA_CATEGORIES) {
      const value = { ...budget(1), category, id: `EUR-${category}` }
      expect(CasaBudgetSchema.safeParse(value).success).toBe(true)
      expect(CasaBudgetSchema.safeParse({ ...value, currency: 'BRL' }).success).toBe(false)
    }
  })
})
