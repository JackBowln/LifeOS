import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { RecurringExpense } from '@lifeos/contracts'
import {
  createOrgAndUpdate,
  createOrgIfAbsent,
  subscribeOrg,
  updateOrg,
} from '@/core/organization/organization.repo'
import { useFinanceStore } from './finance.store'

vi.mock('@/core/organization/organization.repo', () => ({
  subscribeOrg: vi.fn(() => () => {}),
  createOrg: vi.fn(),
  updateOrg: vi.fn(),
  createOrgIfAbsent: vi.fn(),
  createOrgAndUpdate: vi.fn(),
}))

const filters = () =>
  vi
    .mocked(subscribeOrg)
    .mock.calls.filter((call) => call[1] === 'transactions')
    .map((call) => call[4])

describe('alcance dos lançamentos', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(subscribeOrg).mockClear()
  })

  it('o Hoje abre só o mês; Finanças troca pelo histórico completo e o Hoje o aproveita', () => {
    const finance = useFinanceStore()
    finance.start('u1', '2026-12')
    finance.start('u1', '2026-12')
    expect(filters()).toEqual([{ field: 'date', from: '2026-12-01', to: '2026-12-31' }])
    finance.start('u1')
    expect(filters()).toHaveLength(2)
    expect(filters()[1]).toBeUndefined()
    finance.start('u1', '2026-12')
    expect(filters()).toHaveLength(2)
  })

  it('virar o mês troca o período, e só fica pronto com a resposta', () => {
    const finance = useFinanceStore()
    finance.start('u1', '2026-12')
    vi.mocked(subscribeOrg).mock.calls[0]![3].onData([], 0)
    expect(finance.loaded).toBe(true)
    finance.start('u1', '2027-01')
    expect(finance.loaded).toBe(false)
    expect(filters().at(-1)).toEqual({ field: 'date', from: '2027-01-01', to: '2027-01-31' })
  })
})

describe('orçamentos', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('cria um por categoria; salvar de novo com outra grafia, mesmo removido, troca o limite', async () => {
    const finance = useFinanceStore()
    finance.start('u1')
    const call = vi.mocked(subscribeOrg).mock.calls.find((item) => item[1] === 'financeBudgets')!
    call[3].onData([], 0)
    expect(await finance.saveBudget({ category: ' Alimentação ', limitCents: 40000 })).toBe(true)
    const [, , id, created] = vi.mocked(createOrgIfAbsent).mock.calls[0]!
    expect(created).toMatchObject({ category: 'Alimentação', searchKey: 'alimentacao', version: 0 })

    call[3].onData([{ ...created, state: 'deleted', version: 3 }] as never, 0)
    expect(await finance.saveBudget({ category: 'alimentacao', limitCents: 50000 })).toBe(true)
    expect(createOrgIfAbsent).toHaveBeenCalledTimes(1)
    expect(vi.mocked(updateOrg).mock.calls[0]!.slice(2, 5)).toEqual([
      id,
      3,
      { category: 'alimentacao', limitCents: 50000, state: 'active', deletedAt: null },
    ])
  })

  it('limite zero ou categoria vazia não grava', async () => {
    const finance = useFinanceStore()
    finance.start('u1')
    expect(await finance.saveBudget({ category: 'Lazer', limitCents: 0 })).toBe(false)
    expect(await finance.saveBudget({ category: ' ', limitCents: 100 })).toBe(false)
    expect(createOrgIfAbsent).not.toHaveBeenCalled()
  })

  it('falha nos orçamentos não vira erro dos lançamentos', () => {
    const finance = useFinanceStore()
    finance.start('u1')
    const call = vi.mocked(subscribeOrg).mock.calls.find((item) => item[1] === 'financeBudgets')!
    call[3].onError('negado')
    expect(finance.budgetsError).toBe('negado')
    expect(finance.error).toBeNull()
  })
})

describe('despesas recorrentes (LIFE-70)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })
  const expense = {
    id: 'r1',
    version: 4,
    nextDue: '2027-02-28',
    dueDay: 31,
    everyMonths: 1,
    status: 'active',
  } as RecurringExpense
  const draft = {
    kind: 'despesa',
    amountCents: 5000,
    date: '2027-02-27',
    category: 'Casa',
    description: 'Luz',
  }

  it('confirmar grava o lançamento e avança o vencimento juntos', async () => {
    const finance = useFinanceStore()
    finance.start('u1')
    expect(await finance.registerRecurring(expense, draft)).toBe(true)
    const [, create, update] = vi.mocked(createOrgAndUpdate).mock.calls[0]!
    expect(create).toMatchObject({
      name: 'transactions',
      id: 'recorrente-r1-2027-02',
      data: { id: 'recorrente-r1-2027-02', date: '2027-02-27', amountCents: 5000, version: 0 },
    })
    expect(update).toMatchObject({ id: 'r1', version: 4, changes: { nextDue: '2027-03-31' } })
  })

  it('recusa o mês já lançado, mesmo na lixeira', async () => {
    const finance = useFinanceStore()
    finance.start('u1')
    const call = vi.mocked(subscribeOrg).mock.calls.find((item) => item[1] === 'transactions')!
    call[3].onData([{ id: 'recorrente-r1-2027-02', state: 'deleted' }] as never, 0)
    expect(await finance.registerRecurring(expense, draft)).toBe(false)
    expect(finance.actionError).toContain('lixeira')
    expect(createOrgAndUpdate).not.toHaveBeenCalled()
  })

  it('editar sem mudar a data mantém o dia 31; mudar a data troca o dia', async () => {
    const finance = useFinanceStore()
    finance.start('u1')
    const input = { ...draft, everyMonths: 1, nextDue: '2027-02-28', reminderDays: 3 }
    await finance.saveRecurring(expense, input)
    await finance.saveRecurring(expense, { ...input, nextDue: '2027-03-10' })
    const days = vi.mocked(updateOrg).mock.calls.map(([, , , , changes]) => changes['dueDay'])
    expect(days).toEqual([31, 10])
    expect(await finance.saveRecurring(expense, { ...input, reminderDays: '' })).toBe(false)
    expect(finance.actionError).toBe('Informe de quantos dias antes quer ser avisado')
  })
})
