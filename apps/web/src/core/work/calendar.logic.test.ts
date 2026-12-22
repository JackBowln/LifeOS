import { describe, expect, it } from 'vitest'
import type { Task } from '@lifeos/contracts'
import {
  longDate,
  monthGrid,
  monthTitle,
  shiftMonth,
  tasksByDate,
  undatedTasks,
  weekdayHeaders,
} from './calendar.logic'

function task(id: string, dueDate: string | null, state: Task['state'] = 'active'): Task {
  return {
    id,
    title: id,
    workspaceId: 'ws1',
    state,
    createdBy: 'a',
    updatedBy: 'a',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    version: 0,
    schemaVersion: 1,
    description: '',
    status: 'todo',
    priority: 'none',
    projectId: null,
    dueDate,
    estimateMinutes: null,
    completedAt: null,
    origin: 'manual',
    blockedBy: [],
    cover: null,
    labels: [],
    checklist: [],
    progress: null,
    order: null,
    recurrence: null,
    searchKey: id,
    deletedAt: null,
  }
}

const days = (weeks: (string | null)[][]) =>
  weeks.flat().filter((cell): cell is string => cell !== null)

describe('grade do mês', () => {
  it('dezembro de 2026 tem 31 dias e colunas de 7 células', () => {
    const weeks = monthGrid({ year: 2026, month: 12 }, 'monday')
    expect(weeks.every((week) => week.length === 7)).toBe(true)
    expect(days(weeks)).toHaveLength(31)
    expect(days(weeks)[0]).toBe('2026-12-01')
  })

  it('começa na segunda ou no domingo conforme a preferência', () => {
    // 1 de dezembro de 2026 é terça-feira.
    expect(monthGrid({ year: 2026, month: 12 }, 'monday')[0]?.indexOf('2026-12-01')).toBe(1)
    expect(monthGrid({ year: 2026, month: 12 }, 'sunday')[0]?.indexOf('2026-12-01')).toBe(2)
  })

  it('fevereiro de 2026 tem 28 dias', () => {
    expect(days(monthGrid({ year: 2026, month: 2 }, 'monday'))).toHaveLength(28)
  })

  it('anda entre meses e anos', () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 })
  })
})

describe('textos', () => {
  it('nomes em português', () => {
    expect(monthTitle({ year: 2026, month: 12 })).toBe('dezembro de 2026')
    expect(longDate('2026-12-17')).toBe('17 de dezembro de 2026')
    expect(weekdayHeaders('monday')).toHaveLength(7)
  })
})

describe('tarefas no calendário', () => {
  it('agrupa por dia, ignora lixeira e tarefas sem prazo', () => {
    const map = tasksByDate([
      task('a', '2026-12-17'),
      task('b', '2026-12-17'),
      task('c', '2026-12-18', 'deleted'),
      task('d', null),
    ])
    expect(map.get('2026-12-17')?.map((t) => t.id)).toEqual(['a', 'b'])
    expect(map.has('2026-12-18')).toBe(false)
  })

  it('lista tarefas ativas sem prazo', () => {
    expect(
      undatedTasks([task('a', null), task('b', '2026-12-01'), task('c', null, 'deleted')]).map(
        (t) => t.id,
      ),
    ).toEqual(['a'])
  })
})
