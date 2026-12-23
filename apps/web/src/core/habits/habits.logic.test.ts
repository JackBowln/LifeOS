import { describe, expect, it } from 'vitest'
import type { Habit, HabitCheckin } from '@lifeos/contracts'
import {
  completionRate,
  currentStreak,
  dayState,
  dueReminders,
  groupByRoutine,
  isScheduled,
  lastDays,
  progressText,
  weekdayOf,
  weeklyRates,
  type CheckinsByDate,
} from './habits.logic'

// 2026-12-17 é quinta-feira (4). Hábito de segunda a sexta = dias 1 a 5.
const TODAY = '2026-12-17'
const WEEKDAYS = { weekdays: [1, 2, 3, 4, 5], target: 1, kind: 'binary' as const, unit: '' }
const READING = { weekdays: [1, 2, 3, 4, 5], target: 10, kind: 'numeric' as const, unit: 'páginas' }
const EVERY_DAY = { weekdays: [0, 1, 2, 3, 4, 5, 6], target: 1, kind: 'binary' as const, unit: '' }
/** Data de criação anterior a todos os check-ins dos testes. */
const START = '2026-08-01'

function checkin(date: string, status: 'feito' | 'pausa' = 'feito', value = 1): HabitCheckin {
  return {
    id: `h_${date}`,
    ownerId: 'u1',
    habitId: 'h',
    date,
    status,
    value: status === 'pausa' ? 0 : value,
    schemaVersion: 1,
    updatedAt: '2026-12-17T10:00:00.000Z',
    updatedBy: 'u1',
  }
}

function indexOf(...items: HabitCheckin[]): CheckinsByDate {
  return new Map(items.map((item) => [item.date, item]))
}

describe('datas e dias da semana', () => {
  it('calcula o dia da semana de uma data civil', () => {
    expect(weekdayOf(TODAY)).toBe(4)
    expect(weekdayOf('2026-12-13')).toBe(0)
  })

  it('reconhece dias agendados', () => {
    expect(isScheduled(WEEKDAYS, '2026-12-14')).toBe(true)
    expect(isScheduled(WEEKDAYS, '2026-12-13')).toBe(false)
  })

  it('lista os últimos dias em ordem crescente', () => {
    expect(lastDays(TODAY, 3)).toEqual(['2026-12-15', '2026-12-16', '2026-12-17'])
  })
})

describe('sequência', () => {
  it('não tem teto de dias: conta mais de 120 dias seguidos', () => {
    const checkins = indexOf(...lastDays(TODAY, 130).map((date) => checkin(date)))
    expect(currentStreak(EVERY_DAY, checkins, TODAY, START)).toBe(130)
  })

  it('não conta dias anteriores à criação do hábito, mesmo com check-in', () => {
    const checkins = indexOf(...lastDays(TODAY, 10).map((date) => checkin(date)))
    expect(currentStreak(EVERY_DAY, checkins, TODAY, lastDays(TODAY, 6)[0] ?? START)).toBe(6)
  })

  it('conta dias seguidos cumpridos; hoje ainda pendente não quebra', () => {
    const checkins = indexOf(checkin('2026-12-16'), checkin('2026-12-15'), checkin('2026-12-14'))
    // Hoje (quinta) sem registro não conta, mas também não quebra. Sábado e domingo são folga.
    expect(currentStreak(WEEKDAYS, checkins, TODAY, START)).toBe(3)
  })

  it('pausa planejada e folga não quebram a sequência', () => {
    const checkins = indexOf(
      checkin('2026-12-17'),
      checkin('2026-12-16'),
      checkin('2026-12-15'),
      checkin('2026-12-14', 'pausa'),
      checkin('2026-12-11'),
    )
    // 17, 16, 15 cumpridos; 14 pausado; 13 e 12 folga; 11 cumprido; 10 sem registro para a sequência.
    expect(currentStreak(WEEKDAYS, checkins, TODAY, START)).toBe(4)
  })

  it('dia passado agendado e não cumprido quebra a sequência', () => {
    const checkins = indexOf(checkin('2026-12-16'), checkin('2026-12-15', 'feito', 0))
    expect(currentStreak(READING, checkins, TODAY, START)).toBe(0)
    const partialToday = indexOf(checkin('2026-12-17', 'feito', 4), checkin('2026-12-16'))
    expect(currentStreak(READING, partialToday, TODAY, START)).toBe(0)
  })

  it('meta numérica só conta quando o valor atinge a meta', () => {
    const below = indexOf(checkin('2026-12-17', 'feito', 9), checkin('2026-12-16', 'feito', 10))
    expect(currentStreak(READING, below, TODAY, START)).toBe(1)
    const reached = indexOf(checkin('2026-12-17', 'feito', 10), checkin('2026-12-16', 'feito', 12))
    expect(currentStreak(READING, reached, TODAY, START)).toBe(2)
  })
})

describe('taxa de cumprimento', () => {
  const period = { today: TODAY, startDate: '2026-12-11', days: 7 }

  it('ignora pausas, folgas e hoje ainda pendente no denominador', () => {
    const checkins = indexOf(
      checkin('2026-12-16'),
      checkin('2026-12-15'),
      checkin('2026-12-14', 'pausa'),
    )
    // Dias que valem: 16, 15, 11 (sem registro = falhou). 14 é pausa; 17 é hoje pendente.
    expect(completionRate(WEEKDAYS, checkins, period)).toEqual({ done: 2, scheduled: 3, rate: 67 })
  })

  it('hoje entra no denominador quando já foi cumprido', () => {
    const checkins = indexOf(
      checkin('2026-12-17'),
      checkin('2026-12-16'),
      checkin('2026-12-15'),
      checkin('2026-12-14', 'pausa'),
    )
    expect(completionRate(WEEKDAYS, checkins, period)).toEqual({ done: 3, scheduled: 4, rate: 75 })
  })

  it('não conta dias anteriores à data de criação do hábito', () => {
    const checkins = indexOf(checkin('2026-12-16'), checkin('2026-12-15'))
    expect(
      completionRate(WEEKDAYS, checkins, { today: TODAY, startDate: '2026-12-16', days: 7 }),
    ).toEqual({ done: 1, scheduled: 1, rate: 100 })
  })

  it('devolve taxa nula quando nenhum dia do período valia', () => {
    const sundayOnly = { weekdays: [0], target: 1, kind: 'binary' as const, unit: '' }
    expect(
      completionRate(sundayOnly, new Map(), { today: TODAY, startDate: '2026-12-01', days: 3 }),
    ).toEqual({ done: 0, scheduled: 0, rate: null })
  })
})

describe('estado do dia', () => {
  it('distingue feito, parcial, falhou, pendente, pausa e folga', () => {
    expect(dayState(WEEKDAYS, undefined, TODAY, TODAY, START)).toBe('pendente')
    expect(dayState(WEEKDAYS, undefined, '2026-12-16', TODAY, START)).toBe('falhou')
    expect(dayState(WEEKDAYS, checkin('2026-12-16'), '2026-12-16', TODAY, START)).toBe('feito')
    expect(dayState(WEEKDAYS, checkin('2026-12-14', 'pausa'), '2026-12-14', TODAY, START)).toBe(
      'pausa',
    )
    expect(dayState(WEEKDAYS, undefined, '2026-12-13', TODAY, START)).toBe('folga')
    expect(dayState(READING, checkin('2026-12-16', 'feito', 3), '2026-12-16', TODAY, START)).toBe(
      'parcial',
    )
    expect(dayState(READING, checkin(TODAY, 'feito', 3), TODAY, TODAY, START)).toBe('parcial')
  })

  it('antes da criação e no futuro não há o que avaliar', () => {
    expect(dayState(EVERY_DAY, undefined, '2026-12-15', TODAY, '2026-12-16')).toBe('fora')
    expect(dayState(EVERY_DAY, undefined, '2026-12-18', TODAY, START)).toBe('fora')
  })
})

describe('texto de progresso', () => {
  it('mostra valor, meta e unidade; binário mostra feito', () => {
    expect(progressText(READING, checkin('2026-12-16', 'feito', 3))).toBe('3 de 10 páginas')
    expect(progressText(WEEKDAYS, checkin('2026-12-16'))).toBe('Feito')
    expect(progressText(WEEKDAYS, checkin('2026-12-14', 'pausa'))).toBe('Pausado')
    expect(progressText(WEEKDAYS, undefined)).toBe('Sem registro')
  })
})

describe('taxa por semana', () => {
  it('separa as semanas pelo primeiro dia escolhido e respeita a criação', () => {
    const checkins = indexOf(checkin('2026-12-10'), checkin('2026-12-14'), checkin('2026-12-15'))
    const period = { today: TODAY, startDate: '2026-12-09', weekStart: 'monday' as const }
    expect(weeklyRates(WEEKDAYS, checkins, period, 3)).toEqual([
      { from: '2026-11-30', to: '2026-12-06', done: 0, scheduled: 0, rate: null },
      // Criado na quarta, 9: valem 9, 10 e 11.
      { from: '2026-12-07', to: '2026-12-13', done: 1, scheduled: 3, rate: 33 },
      // Hoje (17) pendente e os dias futuros ficam fora.
      { from: '2026-12-14', to: '2026-12-20', done: 2, scheduled: 3, rate: 67 },
    ])
    expect(weeklyRates(WEEKDAYS, checkins, { ...period, weekStart: 'sunday' }, 1)[0]?.from).toBe(
      '2026-12-13',
    )
  })
})

function habit(id: string, overrides: Partial<Habit> = {}): Habit {
  return {
    ...EVERY_DAY,
    id,
    ownerId: 'u1',
    name: id,
    state: 'active',
    createdBy: 'u1',
    updatedBy: 'u1',
    createdAt: '2026-08-01T10:00:00.000Z',
    updatedAt: '2026-08-01T10:00:00.000Z',
    version: 0,
    schemaVersion: 1,
    routine: null,
    reminderTime: null,
    searchKey: id,
    deletedAt: null,
    ...overrides,
  }
}

describe('rotinas e lembretes', () => {
  it('agrupa em manhã, ao longo do dia e noite, sem grupos vazios', () => {
    const groups = groupByRoutine([
      habit('noite', { routine: 'noite' }),
      habit('solto'),
      habit('manha', { routine: 'manha' }),
    ])
    expect(groups.map((group) => group.habits[0]?.id)).toEqual(['manha', 'solto', 'noite'])
    expect(groupByRoutine([habit('solto')])).toHaveLength(1)
  })

  it('lembra só depois do horário, no fuso da pessoa, e para quando o hábito é feito', () => {
    const list = [
      habit('tarde', { reminderTime: '12:30' }),
      habit('cedo', { reminderTime: '07:00' }),
      habit('sem horário'),
      habit('folga', { reminderTime: '07:00', weekdays: [0] }),
      habit('arquivado', { reminderTime: '07:00', state: 'archived' }),
    ]
    const at = (iso: string, zone = 'Europe/Lisbon', done?: HabitCheckin) =>
      dueReminders(
        list,
        (id) => (id === 'cedo' ? done : undefined),
        new Date(iso),
        TODAY,
        zone,
      ).map((item) => item.id)
    expect(at('2026-12-17T06:59:00.000Z')).toEqual([])
    expect(at('2026-12-17T07:00:00.000Z')).toEqual(['cedo'])
    expect(at('2026-12-17T12:30:00.000Z')).toEqual(['cedo', 'tarde'])
    expect(at('2026-12-17T12:30:00.000Z', 'America/Sao_Paulo')).toEqual(['cedo'])
    expect(at('2026-12-17T07:00:00.000Z', 'Europe/Lisbon', checkin(TODAY))).toEqual([])
    expect(at('2026-12-17T07:00:00.000Z', 'Europe/Lisbon', checkin(TODAY, 'pausa'))).toEqual([])
  })
})
