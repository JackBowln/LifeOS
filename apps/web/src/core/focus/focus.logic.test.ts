import { describe, expect, it } from 'vitest'
import type { FocusSession } from '@lifeos/contracts'
import {
  actualSeconds,
  canAdjust,
  dueAt,
  focusSummary,
  formatClock,
  isDue,
  recordedSeconds,
  remainingSeconds,
} from './focus.logic'

const START = '2026-12-17T10:00:00.000Z'

function session(overrides: Partial<FocusSession> = {}): FocusSession {
  return {
    id: 's1',
    ownerId: 'u1',
    state: 'active',
    createdBy: 'u1',
    updatedBy: 'u1',
    createdAt: START,
    updatedAt: START,
    version: 0,
    schemaVersion: 1,
    kind: 'focus',
    status: 'running',
    subject: 'Relatório',
    plannedMinutes: 25,
    startedAt: START,
    runningSince: START,
    elapsedSeconds: 0,
    endedAt: null,
    adjustments: [],
    deletedAt: null,
    ...overrides,
  } as FocusSession
}

const at = (iso: string) => new Date(iso)

describe('tempo restante a partir de instantes', () => {
  it('conta a corrida atual pela diferença entre agora e o início da corrida', () => {
    const s = session()
    expect(remainingSeconds(s, at('2026-12-17T10:00:00.000Z'))).toBe(25 * 60)
    expect(remainingSeconds(s, at('2026-12-17T10:10:00.000Z'))).toBe(15 * 60)
  })

  it('não depende de ticks: o mesmo instante dá o mesmo resultado', () => {
    const s = session()
    const now = at('2026-12-17T10:07:30.000Z')
    expect(remainingSeconds(s, now)).toBe(remainingSeconds(s, now))
    expect(recordedSeconds(s, now)).toBe(450)
  })

  it('pausa congela o tempo; retomar soma só a nova corrida', () => {
    const paused = session({
      status: 'paused',
      runningSince: null,
      elapsedSeconds: 600,
    })
    expect(remainingSeconds(paused, at('2026-12-17T11:00:00.000Z'))).toBe(15 * 60)
    const resumed = session({
      runningSince: '2026-12-17T11:00:00.000Z',
      elapsedSeconds: 600,
    })
    expect(remainingSeconds(resumed, at('2026-12-17T11:01:00.000Z'))).toBe(14 * 60)
  })

  it('não fica negativo depois do fim do bloco', () => {
    const s = session()
    expect(remainingSeconds(s, at('2026-12-17T12:00:00.000Z'))).toBe(0)
  })
})

describe('fim do bloco', () => {
  it('calcula o instante do fim e detecta quando já passou, mesmo com a página fechada', () => {
    const s = session({ elapsedSeconds: 120 })
    expect(dueAt(s)?.toISOString()).toBe('2026-12-17T10:23:00.000Z')
    expect(isDue(s, at('2026-12-17T10:22:59.000Z'))).toBe(false)
    expect(isDue(s, at('2026-12-17T10:23:00.000Z'))).toBe(true)
  })

  it('sessão pausada ou encerrada não tem fim de corrida', () => {
    expect(dueAt(session({ status: 'paused', runningSince: null }))).toBeNull()
    expect(
      isDue(
        session({ status: 'completed', runningSince: null, endedAt: START }),
        at('2030-01-01T00:00:00.000Z'),
      ),
    ).toBe(false)
  })
})

describe('tempo real e ajustes', () => {
  it('soma os ajustes auditados ao tempo gravado, sem ficar negativo', () => {
    const now = at('2026-12-17T10:30:00.000Z')
    const withAdjust = session({
      status: 'completed',
      runningSince: null,
      elapsedSeconds: 1500,
      endedAt: '2026-12-17T10:25:00.000Z',
      adjustments: [
        { at: START, seconds: 600, reason: 'Esqueci de iniciar' },
        { at: START, seconds: -60, reason: 'Interrupção' },
      ],
    })
    expect(actualSeconds(withAdjust, now)).toBe(1500 + 540)
    const tooMuch = session({
      status: 'cancelled',
      runningSince: null,
      elapsedSeconds: 0,
      endedAt: START,
      adjustments: [{ at: START, seconds: -300, reason: 'Corrigir' }],
    })
    expect(actualSeconds(tooMuch, now)).toBe(0)
  })

  it('só ajusta sessão encerrada', () => {
    expect(canAdjust({ status: 'running' })).toBe(false)
    expect(canAdjust({ status: 'paused' })).toBe(false)
    expect(canAdjust({ status: 'completed' })).toBe(true)
    expect(canAdjust({ status: 'cancelled' })).toBe(true)
  })
})

describe('formatação do cronômetro', () => {
  it('mostra mm:ss e h:mm:ss', () => {
    expect(formatClock(1500)).toBe('25:00')
    expect(formatClock(59)).toBe('00:59')
    expect(formatClock(3725)).toBe('1:02:05')
    expect(formatClock(-3)).toBe('00:00')
  })
})

describe('resumo do foco', () => {
  it('soma foco encerrado de hoje e os últimos dias, no fuso informado, sem contar pausas', () => {
    const now = at('2026-12-17T15:00:00.000Z')
    const done = (
      id: string,
      endedAt: string,
      seconds: number,
      kind: 'focus' | 'break' = 'focus',
    ) =>
      session({
        id,
        kind,
        status: 'completed',
        runningSince: null,
        elapsedSeconds: seconds,
        endedAt,
      })
    const summary = focusSummary(
      [
        done('a', '2026-12-17T10:00:00.000Z', 1500),
        done('b', '2026-12-16T10:00:00.000Z', 900),
        done('c', '2026-12-17T11:00:00.000Z', 300, 'break'),
        session({ id: 'd', status: 'running' }),
      ],
      now,
      'Europe/Lisbon',
      7,
    )
    expect(summary.todaySeconds).toBe(1500)
    expect(summary.todaySessions).toBe(1)
    expect(summary.days.at(-1)).toEqual({ date: '2026-12-17', seconds: 1500 })
    expect(summary.days.at(-2)).toEqual({ date: '2026-12-16', seconds: 900 })
    expect(summary.days).toHaveLength(7)
  })
})
