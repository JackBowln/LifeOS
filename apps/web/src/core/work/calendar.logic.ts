import type { Task } from '@lifeos/contracts'
import { addDaysTo, compareTasks } from './work.logic'

export type WeekStart = 'monday' | 'sunday'

export interface MonthRef {
  year: number
  month: number
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** Data civil AAAA-MM-DD a partir de ano, mês (1-12) e dia. */
export function civilDate(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`
}

/** Mês de uma data civil. */
export function monthOf(date: string): MonthRef {
  const [year, month] = date.split('-').map(Number) as [number, number, number]
  return { year, month }
}

/** Anda N meses (negativo volta), cruzando anos. */
export function shiftMonth(ref: MonthRef, delta: number): MonthRef {
  const index = ref.year * 12 + (ref.month - 1) + delta
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

/**
 * Grade do mês: semanas de 7 células. Célula vazia = null (dia de outro mês).
 * A primeira coluna segue a preferência do usuário (segunda ou domingo).
 */
export function monthGrid(ref: MonthRef, weekStart: WeekStart): (string | null)[][] {
  const first = new Date(Date.UTC(ref.year, ref.month - 1, 1))
  const daysInMonth = new Date(Date.UTC(ref.year, ref.month, 0)).getUTCDate()
  const weekday = first.getUTCDay() // 0 = domingo
  const offset = weekStart === 'monday' ? (weekday + 6) % 7 : weekday

  const cells: (string | null)[] = Array.from({ length: offset }, () => null)
  for (let day = 1; day <= daysInMonth; day += 1) cells.push(civilDate(ref.year, ref.month, day))
  while (cells.length % 7 !== 0) cells.push(null)

  const weeks: (string | null)[][] = []
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7))
  return weeks
}

/** Cabeçalhos curtos dos dias da semana, na ordem da grade (pt-BR). */
export function weekdayHeaders(weekStart: WeekStart): string[] {
  const names: string[] = []
  // 2026-12-06 é domingo; usamos datas fixas para não depender do dia atual.
  const sunday = Date.UTC(2026, 11, 6)
  const start = weekStart === 'monday' ? 1 : 0
  for (let i = 0; i < 7; i += 1) {
    const date = new Date(sunday + ((start + i) % 7) * 86_400_000)
    names.push(
      new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' })
        .format(date)
        .replace('.', ''),
    )
  }
  return names
}

/** Nome do mês com ano, em português: "dezembro de 2026". */
export function monthTitle(ref: MonthRef): string {
  const date = new Date(Date.UTC(ref.year, ref.month - 1, 1))
  return new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

/** Data por extenso: "17 de dezembro de 2026". */
export function longDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const value = new Date(Date.UTC(year, month - 1, day))
  return new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(value)
}

/** Tarefas ativas agrupadas pela data de prazo, já ordenadas dentro de cada dia. */
export function tasksByDate(tasks: Task[]): Map<string, Task[]> {
  const map = new Map<string, Task[]>()
  for (const task of tasks) {
    if (task.state !== 'active' || !task.dueDate) continue
    const list = map.get(task.dueDate) ?? []
    list.push(task)
    map.set(task.dueDate, list)
  }
  for (const list of map.values()) list.sort(compareTasks)
  return map
}

/** Tarefas ativas sem prazo: ficam fora da grade, mas continuam visíveis. */
export function undatedTasks(tasks: Task[]): Task[] {
  return tasks.filter((task) => task.state === 'active' && task.dueDate === null).sort(compareTasks)
}

/** As últimas `count` semanas, da mais antiga para a atual, no primeiro dia escolhido pela pessoa. */
export function lastWeeks(
  today: string,
  weekStart: WeekStart,
  count: number,
): { from: string; to: string }[] {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay()
  const sinceStart = weekStart === 'monday' ? (weekday + 6) % 7 : weekday
  return Array.from({ length: count }, (_, index) => {
    const from = addDaysTo(today, -sinceStart - 7 * (count - 1 - index))
    return { from, to: addDaysTo(from, 6) }
  })
}
