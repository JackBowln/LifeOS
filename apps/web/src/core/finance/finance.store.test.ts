import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { subscribeOrg } from '@/core/organization/organization.repo'
import { useFinanceStore } from './finance.store'

vi.mock('@/core/organization/organization.repo', () => ({
  subscribeOrg: vi.fn(() => () => {}),
  createOrg: vi.fn(),
  updateOrg: vi.fn(),
}))

const filters = () => vi.mocked(subscribeOrg).mock.calls.map((call) => call[4])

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
