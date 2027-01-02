import { describe, expect, it } from 'vitest'
import type { FocusSession, Habit, HabitCheckin, Task, Transaction } from '@lifeos/contracts'
import { summaryBetween } from '@/core/finance/finance.logic'
import { focusBetween } from '@/core/focus/focus.logic'
import { habitsOfWeek, tasksOfWeek } from './review.logic'

// Semana de segunda, que cruza dois meses.
const WEEK = { from: '2026-11-30', to: '2026-12-06' }
const LISBON = 'Europe/Lisbon'
const TOKYO = 'Asia/Tokyo'

const task = (id: string, overrides: Partial<Task>) =>
  ({
    id,
    title: id,
    state: 'active',
    status: 'todo',
    priority: 'none',
    dueDate: null,
    completedAt: null,
    ...overrides,
  }) as Task
const done = (id: string, completedAt: string) => task(id, { status: 'done', completedAt })

describe('revisão semanal', () => {
  it('separa as concluídas e as que ficaram em aberto na semana', () => {
    const { done: closed, open } = tasksOfWeek(
      [
        done('primeiro dia', '2026-11-30T00:00:00.000Z'),
        done('último dia', '2026-12-06T23:59:00.000Z'),
        done('semana seguinte', '2026-12-07T00:00:00.000Z'),
        task('aberta', { dueDate: '2026-12-06' }),
        task('outro prazo', { dueDate: '2026-12-07' }),
        task('na lixeira', { dueDate: '2026-12-06', state: 'deleted' }),
      ],
      WEEK,
      LISBON,
    )
    expect(closed.map(({ id }) => id)).toEqual(['último dia', 'primeiro dia'])
    expect(open.map(({ id }) => id)).toEqual(['aberta'])
  })

  it('o fuso decide a semana: domingo à noite em Lisboa já é segunda em Tóquio', () => {
    const late = [done('tarde', '2026-12-06T20:00:00.000Z')]
    expect(tasksOfWeek(late, WEEK, LISBON).done).toHaveLength(1)
    expect(tasksOfWeek(late, WEEK, TOKYO).done).toHaveLength(0)

    const session = {
      kind: 'focus',
      status: 'completed',
      startedAt: '2026-12-06T19:30:00.000Z',
      endedAt: '2026-12-06T20:00:00.000Z',
      runningSince: null,
      elapsedSeconds: 1500,
      adjustments: [],
    } as unknown as FocusSession
    const now = new Date('2026-12-08T10:00:00.000Z')
    const pause = { ...session, kind: 'break' } as FocusSession
    const range = [WEEK.from, WEEK.to] as const
    expect(focusBetween([session, pause], now, LISBON, ...range)).toEqual({
      seconds: 1500,
      sessions: 1,
    })
    expect(focusBetween([session], now, TOKYO, ...range)).toEqual({ seconds: 0, sessions: 0 })
  })

  it('conta só os dias em que o hábito valia e já existia', () => {
    const habit = (id: string, overrides: Partial<Habit> = {}) =>
      ({
        id,
        name: id,
        state: 'active',
        weekdays: [1, 2, 3, 4, 5],
        target: 1,
        createdAt: '2026-12-02T10:00:00.000Z',
        ...overrides,
      }) as Habit
    const checkin = { status: 'feito', value: 1 } as HabitCheckin
    const rows = habitsOfWeek(
      [
        habit('Ler'),
        habit('Novo', { createdAt: '2026-12-08T10:00:00.000Z' }),
        habit('Antigo', { state: 'archived' }),
      ],
      () => new Map([['2026-12-03', checkin]]),
      WEEK,
      '2026-12-10',
      LISBON,
    )
    // De quarta a sexta: três dias, um feito.
    expect(rows).toEqual([{ id: 'Ler', name: 'Ler', done: 1, scheduled: 3 }])
  })

  it('soma lançamentos dos dois meses da semana, sem a lixeira', () => {
    const entry = (date: string, kind: string, amountCents: number, state = 'active') =>
      ({ date, kind, amountCents, state }) as Transaction
    expect(
      summaryBetween(
        [
          entry('2026-11-30', 'despesa', 1000),
          entry('2026-12-06', 'receita', 5000),
          entry('2026-12-07', 'despesa', 9999),
          entry('2026-12-01', 'despesa', 9999, 'deleted'),
        ],
        WEEK.from,
        WEEK.to,
      ),
    ).toEqual({ incomeCents: 5000, expenseCents: 1000, balanceCents: 4000, count: 2 })
  })
})
