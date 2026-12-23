import type { Habit, HabitCheckin, HabitKind, HabitRoutine } from '@lifeos/contracts'
import { minutesOfDayIn } from '@/core/calendar/zone'
import { byUpdatedDesc } from '@/core/organization/organization.logic'
import { addDaysTo } from '@/core/work/work.logic'

/**
 * Regras de hábitos (ADR-045), sem efeitos colaterais. Datas são civis (AAAA-MM-DD) no fuso do
 * usuário, então "hoje" vem de fora e o cálculo não depende do fuso do navegador.
 *
 * - Dia fora da programação é folga: não conta e não quebra a sequência.
 * - Pausa planejada também é neutra: não conta, não quebra e não entra na taxa.
 * - Hoje ainda não concluído não quebra a sequência; dia passado agendado e não feito quebra.
 */

/** Check-ins de um hábito, indexados por data civil. */
export type CheckinsByDate = ReadonlyMap<string, HabitCheckin>

/** "fora" = antes da criação do hábito ou no futuro: não há o que avaliar. */
export type DayState = 'feito' | 'parcial' | 'falhou' | 'pendente' | 'pausa' | 'folga' | 'fora'

export const KIND_LABEL: Record<HabitKind, string> = {
  binary: 'Sim ou não',
  numeric: 'Quantidade',
  duration: 'Duração',
}

export const ROUTINE_LABEL: Record<HabitRoutine, string> = {
  manha: 'Rotina matinal',
  noite: 'Rotina noturna',
}

export const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const

/** Dia da semana de uma data civil: 0 = domingo ... 6 = sábado, sem depender do fuso do navegador. */
export function weekdayOf(date: string): number {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

export function isScheduled(habit: Pick<Habit, 'weekdays'>, date: string): boolean {
  return habit.weekdays.includes(weekdayOf(date))
}

/** Hábitos ativos que valem na data, do alterado há menos tempo para o mais antigo. */
export function habitsFor(habits: Habit[], date: string): Habit[] {
  return byUpdatedDesc(
    habits.filter((habit) => habit.state === 'active' && isScheduled(habit, date)),
  )
}

/** Concluído quando o check-in está como feito e atinge a meta. */
export function isDone(
  habit: Pick<Habit, 'target'>,
  checkin: Pick<HabitCheckin, 'status' | 'value'> | undefined,
): boolean {
  return checkin !== undefined && checkin.status === 'feito' && checkin.value >= habit.target
}

/** Situação de um dia para exibição. "pendente" só existe para hoje, ainda sem conclusão. */
export function dayState(
  habit: Pick<Habit, 'weekdays' | 'target'>,
  checkin: Pick<HabitCheckin, 'status' | 'value'> | undefined,
  date: string,
  today: string,
  startDate: string,
): DayState {
  if (date < startDate || date > today) return 'fora'
  if (checkin?.status === 'pausa') return 'pausa'
  if (!isScheduled(habit, date)) return 'folga'
  if (isDone(habit, checkin)) return 'feito'
  if (date === today) return checkin ? 'parcial' : 'pendente'
  return checkin ? 'parcial' : 'falhou'
}

/**
 * Quantos dias seguidos, até hoje, o hábito foi cumprido nos dias em que valia. Não há teto de
 * dias: a conta vai até `startDate` (criação do hábito), e os check-ins são lidos por completo.
 */
export function currentStreak(
  habit: Pick<Habit, 'weekdays' | 'target'>,
  checkins: CheckinsByDate,
  today: string,
  startDate: string,
): number {
  let streak = 0
  for (let offset = 0; ; offset += 1) {
    const date = addDaysTo(today, -offset)
    if (date < startDate) break
    const checkin = checkins.get(date)
    if (checkin?.status === 'pausa' || !isScheduled(habit, date)) continue
    if (isDone(habit, checkin)) {
      streak += 1
      continue
    }
    if (offset === 0) continue
    break
  }
  return streak
}

export interface CompletionRate {
  done: number
  scheduled: number
  /** Percentual inteiro, ou null quando nenhum dia valia no período. */
  rate: number | null
}

/**
 * Taxa de cumprimento de `days` dias até hoje, sem contar pausas, folgas, hoje ainda pendente e
 * dias antes de `startDate` (data em que o hábito foi criado).
 */
export function completionRate(
  habit: Pick<Habit, 'weekdays' | 'target'>,
  checkins: CheckinsByDate,
  period: { today: string; startDate: string; days: number },
): CompletionRate {
  const from = addDaysTo(period.today, 1 - period.days)
  return rateBetween(habit, checkins, { ...period, from, to: period.today })
}

/** A mesma taxa em um intervalo qualquer, com as duas pontas incluídas. */
function rateBetween(
  habit: Pick<Habit, 'weekdays' | 'target'>,
  checkins: CheckinsByDate,
  period: { today: string; startDate: string; from: string; to: string },
): CompletionRate {
  let scheduled = 0
  let done = 0
  for (let date = period.from; date <= period.to; date = addDaysTo(date, 1)) {
    if (date < period.startDate || date > period.today) continue
    const checkin = checkins.get(date)
    if (checkin?.status === 'pausa' || !isScheduled(habit, date)) continue
    if (date === period.today && !isDone(habit, checkin)) continue
    scheduled += 1
    if (isDone(habit, checkin)) done += 1
  }
  return {
    done,
    scheduled,
    rate: scheduled === 0 ? null : Math.round((done / scheduled) * 100),
  }
}

export interface WeekRate extends CompletionRate {
  from: string
  to: string
}

/** Taxa de cada uma das últimas `count` semanas, da mais antiga para a atual. */
export function weeklyRates(
  habit: Pick<Habit, 'weekdays' | 'target'>,
  checkins: CheckinsByDate,
  period: { today: string; startDate: string; weekStart: 'monday' | 'sunday' },
  count: number,
): WeekRate[] {
  const weekday = weekdayOf(period.today)
  const sinceStart = period.weekStart === 'monday' ? (weekday + 6) % 7 : weekday
  return Array.from({ length: count }, (_, index) => {
    const from = addDaysTo(period.today, -sinceStart - 7 * (count - 1 - index))
    const to = addDaysTo(from, 6)
    return { from, to, ...rateBetween(habit, checkins, { ...period, from, to }) }
  })
}

export interface RoutineGroup {
  routine: HabitRoutine | null
  title: string
  habits: Habit[]
}

/** Hábitos do dia separados em manhã, sem rotina e noite. Grupos vazios não aparecem. */
export function groupByRoutine(habits: Habit[]): RoutineGroup[] {
  return (['manha', null, 'noite'] as const)
    .map((routine) => ({
      routine,
      title: routine ? ROUTINE_LABEL[routine] : 'Ao longo do dia',
      habits: habits.filter((habit) => habit.routine === routine),
    }))
    .filter((group) => group.habits.length > 0)
}

/** Hábitos de hoje com o horário do lembrete já passado e sem conclusão nem pausa. */
export function dueReminders(
  habits: Habit[],
  checkinOf: (habitId: string) => HabitCheckin | undefined,
  now: Date,
  today: string,
  timeZone: string,
): Habit[] {
  const minutes = minutesOfDayIn(now, timeZone)
  const clock = [Math.floor(minutes / 60), minutes % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':')
  return habitsFor(habits, today)
    .filter((habit) => {
      const checkin = checkinOf(habit.id)
      if (habit.reminderTime === null || habit.reminderTime > clock) return false
      return checkin?.status !== 'pausa' && !isDone(habit, checkin)
    })
    .sort((a, b) => (a.reminderTime ?? '').localeCompare(b.reminderTime ?? ''))
}

/** Datas civis dos últimos `count` dias até hoje, do mais antigo para o mais recente. */
export function lastDays(today: string, count: number): string[] {
  const dates: string[] = []
  for (let offset = count - 1; offset >= 0; offset -= 1) dates.push(addDaysTo(today, -offset))
  return dates
}

/** Texto do progresso de um dia: "Feito", "3 de 10 páginas" ou "Pausado". */
export function progressText(
  habit: Pick<Habit, 'kind' | 'unit' | 'target'>,
  checkin: Pick<HabitCheckin, 'status' | 'value'> | undefined,
): string {
  if (!checkin) return 'Sem registro'
  if (checkin.status === 'pausa') return 'Pausado'
  if (habit.kind === 'binary') return 'Feito'
  const unit = habit.unit ? ` ${habit.unit}` : ''
  return `${formatNumber(checkin.value)} de ${formatNumber(habit.target)}${unit}`
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(value)
}
