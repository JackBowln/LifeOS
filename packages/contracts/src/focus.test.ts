import { describe, expect, it } from 'vitest'
import { FocusAdjustmentDraftSchema, FocusSessionSchema, FocusStartSchema } from './index'

const base = {
  id: 's1',
  ownerId: 'u1',
  state: 'active',
  createdBy: 'u1',
  updatedBy: 'u1',
  createdAt: '2026-12-17T10:00:00.000Z',
  updatedAt: '2026-12-17T10:00:00.000Z',
  version: 0,
  schemaVersion: 1,
  kind: 'focus',
  status: 'running',
  subject: 'Relatório',
  plannedMinutes: 25,
  startedAt: '2026-12-17T10:00:00.000Z',
  runningSince: '2026-12-17T10:00:00.000Z',
  elapsedSeconds: 0,
  endedAt: null,
  adjustments: [],
  searchKey: 'relatorio',
  deletedAt: null,
}

describe('FocusStartSchema', () => {
  it('a ligação precisa de uma tarefa ou de um projeto', () => {
    const link = { workspaceId: 'w1', task: null, project: null }
    const parse = (value: unknown) =>
      FocusStartSchema.safeParse({ plannedMinutes: 25, link: value }).success
    expect(parse(link)).toBe(false)
    expect(parse({ ...link, project: { id: 'p1', title: 'Livro' } })).toBe(true)
  })

  it('usa foco como padrão e aparamos o assunto', () => {
    expect(FocusStartSchema.parse({ plannedMinutes: 25, subject: '  Estudo ' })).toEqual({
      kind: 'focus',
      plannedMinutes: 25,
      subject: 'Estudo',
      link: null,
    })
  })

  it('recusa minutos fora de 1 a 240 e não inteiros', () => {
    expect(FocusStartSchema.safeParse({ plannedMinutes: 0 }).success).toBe(false)
    expect(FocusStartSchema.safeParse({ plannedMinutes: 241 }).success).toBe(false)
    expect(FocusStartSchema.safeParse({ plannedMinutes: 10.5 }).success).toBe(false)
  })
})

describe('FocusAdjustmentDraftSchema', () => {
  it('exige ajuste diferente de zero e motivo', () => {
    expect(FocusAdjustmentDraftSchema.safeParse({ minutes: 0, reason: 'x' }).success).toBe(false)
    expect(FocusAdjustmentDraftSchema.safeParse({ minutes: 5, reason: '  ' }).success).toBe(false)
    expect(
      FocusAdjustmentDraftSchema.safeParse({ minutes: -5, reason: 'Interrupção' }).success,
    ).toBe(true)
  })
})

describe('FocusSessionSchema', () => {
  it('aceita sessão correndo com instante de corrida', () => {
    expect(FocusSessionSchema.safeParse(base).success).toBe(true)
  })

  it('recusa corrida sem instante e pausa com corrida em andamento', () => {
    expect(FocusSessionSchema.safeParse({ ...base, runningSince: null }).success).toBe(false)
    expect(
      FocusSessionSchema.safeParse({ ...base, status: 'paused', runningSince: base.runningSince })
        .success,
    ).toBe(false)
    expect(
      FocusSessionSchema.safeParse({ ...base, status: 'paused', runningSince: null }).success,
    ).toBe(true)
  })

  it('exige data de término em sessão concluída ou cancelada', () => {
    const completed = { ...base, status: 'completed', runningSince: null, elapsedSeconds: 1500 }
    expect(FocusSessionSchema.safeParse(completed).success).toBe(false)
    expect(
      FocusSessionSchema.safeParse({ ...completed, endedAt: '2026-12-17T10:25:00.000Z' }).success,
    ).toBe(true)
  })

  it('limita o acumulado e a lista de ajustes', () => {
    expect(FocusSessionSchema.safeParse({ ...base, elapsedSeconds: -1 }).success).toBe(false)
    const adjustments = Array.from({ length: 21 }, () => ({
      at: base.createdAt,
      seconds: 60,
      reason: 'x',
    }))
    expect(FocusSessionSchema.safeParse({ ...base, adjustments }).success).toBe(false)
  })
})
