import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { subscribeOrg } from '@/core/organization/organization.repo'
import { useHabitsStore } from './habits.store'

vi.mock('@/core/organization/organization.repo', () => ({
  subscribeOrg: vi.fn(() => () => {}),
  createOrg: vi.fn(),
  deleteOrg: vi.fn(),
  updateOrg: vi.fn(),
  upsertOrg: vi.fn(),
}))

/** Filtro usado em cada assinatura de check-ins já aberta. */
const filters = () =>
  vi
    .mocked(subscribeOrg)
    .mock.calls.filter((call) => call[1] === 'habitCheckins')
    .map((call) => call[4])

describe('alcance dos check-ins', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(subscribeOrg).mockClear()
  })

  it('o Hoje abre só o dia; o módulo Hábitos troca pelo histórico completo', () => {
    const habits = useHabitsStore()
    habits.start('u1', '2026-12-22')
    habits.start('u1', '2026-12-22')
    expect(filters()).toEqual([{ field: 'date', value: '2026-12-22' }])
    habits.start('u1')
    expect(filters()).toHaveLength(2)
    expect(filters()[1]).toBeUndefined()
    // Voltar ao Hoje aproveita o histórico já carregado.
    habits.start('u1', '2026-12-22')
    expect(filters()).toHaveLength(2)
  })

  it('virar o dia troca a data, e só fica pronto com as duas respostas', () => {
    const habits = useHabitsStore()
    habits.start('u1', '2026-12-22')
    habits.start('u1', '2026-12-23')
    expect(filters().at(-1)).toEqual({ field: 'date', value: '2026-12-23' })
    const [list, checkins] = vi.mocked(subscribeOrg).mock.calls.slice(-2)
    list![3].onData([], 0)
    expect(habits.loaded).toBe(false)
    checkins![3].onData([], 0)
    expect(habits.loaded).toBe(true)
  })
})
