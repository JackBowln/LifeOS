import { describe, expect, it } from 'vitest'
import type { Interview, InterviewStatus } from '@lifeos/contracts'
import {
  archivedInterviews,
  instantFromLocal,
  localFromInstant,
  pastInterviews,
  interviewsNeedingOutcome,
  interviewsOfApplication,
  upcomingInterviews,
} from './interviews.logic'

const NOW = '2026-12-18T12:00:00.000Z'

function interview(id: string, scheduledAt: string, overrides: Partial<Interview> = {}): Interview {
  const status: InterviewStatus = overrides.status ?? 'agendada'
  return {
    id,
    ownerId: 'alice',
    state: 'active',
    createdBy: 'alice',
    updatedBy: 'alice',
    createdAt: NOW,
    updatedAt: NOW,
    version: 0,
    schemaVersion: 1,
    applicationId: 'app-1',
    scheduledAt,
    kind: 'rh',
    format: 'online',
    place: '',
    notes: '',
    searchKey: '',
    deletedAt: null,
    ...overrides,
    status,
  }
}

describe('upcomingInterviews', () => {
  it('mostra só agendadas a partir de agora, da mais próxima', () => {
    const list = [
      interview('later', '2026-12-30T10:00:00.000Z'),
      interview('past', '2026-12-01T10:00:00.000Z'),
      interview('soon', '2026-12-19T09:00:00.000Z'),
      interview('done', '2026-12-20T09:00:00.000Z', { status: 'realizada' }),
      interview('trash', '2026-12-21T09:00:00.000Z', { state: 'deleted' }),
    ]
    expect(upcomingInterviews(list, NOW).map((i) => i.id)).toEqual(['soon', 'later'])
  })

  it('compara instantes e não texto: frações de segundo diferentes', () => {
    const list = [interview('a', '2026-12-18T12:00:00.5Z'), interview('b', '2026-12-18T12:00:00Z')]
    expect(upcomingInterviews(list, NOW).map((i) => i.id)).toEqual(['b', 'a'])
  })

  it('aceita limite', () => {
    const list = [
      interview('a', '2026-12-19T09:00:00.000Z'),
      interview('b', '2026-12-20T09:00:00.000Z'),
    ]
    expect(upcomingInterviews(list, NOW, 1).map((i) => i.id)).toEqual(['a'])
  })
})

describe('interviewsNeedingOutcome', () => {
  it('agendadas que já passaram, da mais recente', () => {
    const list = [
      interview('old', '2026-12-01T10:00:00.000Z'),
      interview('recent', '2026-12-17T10:00:00.000Z'),
      interview('future', '2026-12-30T10:00:00.000Z'),
      interview('closed', '2026-12-16T10:00:00.000Z', { status: 'cancelada' }),
    ]
    expect(interviewsNeedingOutcome(list, NOW).map((i) => i.id)).toEqual(['recent', 'old'])
  })
})

describe('interviewsOfApplication', () => {
  it('filtra pela candidatura e ordena do início para o fim', () => {
    const list = [
      interview('b', '2026-12-25T10:00:00.000Z', { applicationId: 'app-1' }),
      interview('a', '2026-12-20T10:00:00.000Z', { applicationId: 'app-1' }),
      interview('x', '2026-12-21T10:00:00.000Z', { applicationId: 'app-2' }),
    ]
    expect(interviewsOfApplication(list, 'app-1').map((i) => i.id)).toEqual(['a', 'b'])
  })
})

describe('instantFromLocal', () => {
  it('converte o horário local do aparelho para instante UTC', () => {
    const expected = new Date(2026, 11, 20, 14, 30).toISOString()
    expect(instantFromLocal('2026-12-20T14:30')).toBe(expected)
  })

  it('recusa formato inválido e datas que não existem', () => {
    expect(instantFromLocal('')).toBeNull()
    expect(instantFromLocal('2026-12-20 14:30')).toBeNull()
    expect(instantFromLocal('2026-02-31T10:00')).toBeNull()
    expect(instantFromLocal('2026-12-20T25:00')).toBeNull()
  })
})

describe('localFromInstant', () => {
  it('desfaz instantFromLocal', () => {
    const iso = instantFromLocal('2026-03-05T09:07')
    expect(iso && localFromInstant(iso)).toBe('2026-03-05T09:07')
  })
})

describe('anteriores e arquivadas', () => {
  it('separa por desfecho e estado, da mais recente', () => {
    const list = [
      interview('antiga', '2026-12-01T10:00:00.000Z', { status: 'realizada' }),
      interview('nova', '2026-12-10T10:00:00.000Z', { status: 'cancelada' }),
      interview('agendada', '2026-12-11T10:00:00.000Z'),
      interview('guardada', '2026-12-12T10:00:00.000Z', { status: 'realizada', state: 'archived' }),
    ]
    expect(pastInterviews(list).map((i) => i.id)).toEqual(['nova', 'antiga'])
    expect(archivedInterviews(list).map((i) => i.id)).toEqual(['guardada'])
  })
})
