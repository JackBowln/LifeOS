import { describe, expect, it } from 'vitest'
import { ScheduleDraftSchema } from './schedule'

const draft = {
  kind: 'folga',
  startDate: '2026-12-24',
  endDate: '2026-12-26',
  personName: ' Ana ',
  note: '',
}

describe('folgas e dias de trabalho', () => {
  it('aceita um período e um dia só, e limpa o nome', () => {
    expect(ScheduleDraftSchema.parse(draft).personName).toBe('Ana')
    expect(ScheduleDraftSchema.safeParse({ ...draft, endDate: draft.startDate }).success).toBe(true)
  })

  it('recusa fim antes do início, data inexistente, tipo desconhecido e nome vazio', () => {
    for (const change of [
      { endDate: '2026-12-23' },
      { startDate: '2026-02-30' },
      { kind: 'ferias' },
      { personName: '  ' },
    ])
      expect(ScheduleDraftSchema.safeParse({ ...draft, ...change }).success).toBe(false)
  })
})
