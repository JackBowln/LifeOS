import { isTaskDone, type Task } from '@lifeos/contracts'
import { blockersOf, compareTasks } from '@/core/work/work.logic'
import { civilDateOf, minutesOfDayIn } from './zone'

/**
 * Planejador de um dia: sugere blocos para as tarefas abertas com estimativa. É só uma sugestão:
 * nada é gravado. Minutos são contados desde a meia-noite no fuso do usuário.
 */

export interface BusyInterval {
  start: number
  end: number
}

export interface PlannerOptions {
  /** Início da janela de trabalho (padrão 09:00). */
  dayStart?: number
  /** Fim da janela de trabalho (padrão 18:00). */
  dayEnd?: number
  /** Pausa reservada depois de cada bloco (padrão 10 min). */
  pauseMinutes?: number
  /** Limite de minutos de trabalho planejados no dia (padrão 6 h). */
  maxDailyMinutes?: number
}

export interface PlannedBlock {
  taskId: string
  title: string
  start: number
  end: number
}

export interface PlanResult {
  blocks: PlannedBlock[]
  /** Tarefas que não couberam na janela, no limite de carga ou por dependência. */
  unscheduled: Task[]
}

const DEFAULTS = { dayStart: 9 * 60, dayEnd: 18 * 60, pauseMinutes: 10, maxDailyMinutes: 360 }

/** Janelas livres dentro da janela de trabalho, descontando os compromissos. */
export function freeIntervalsOf(
  dayStart: number,
  dayEnd: number,
  busy: BusyInterval[],
): BusyInterval[] {
  let free: BusyInterval[] = [{ start: dayStart, end: dayEnd }]
  for (const block of [...busy].sort((a, b) => a.start - b.start)) {
    free = free.flatMap((slot) => {
      if (block.end <= slot.start || block.start >= slot.end) return [slot]
      const pieces: BusyInterval[] = []
      if (block.start > slot.start) pieces.push({ start: slot.start, end: block.start })
      if (block.end < slot.end) pieces.push({ start: block.end, end: slot.end })
      return pieces
    })
  }
  return free.filter((slot) => slot.end > slot.start)
}

/** Ordem do planejamento: o que venceu ou vence primeiro; depois prioridade e título. */
function planningOrder(a: Task, b: Task): number {
  const due = (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31')
  return due !== 0 ? due : compareTasks(a, b)
}

export function planDay(
  tasks: Task[],
  busy: BusyInterval[],
  options: PlannerOptions = {},
): PlanResult {
  const dayStart = options.dayStart ?? DEFAULTS.dayStart
  const dayEnd = options.dayEnd ?? DEFAULTS.dayEnd
  const pause = options.pauseMinutes ?? DEFAULTS.pauseMinutes
  const maxDaily = options.maxDailyMinutes ?? DEFAULTS.maxDailyMinutes

  const candidates = tasks
    .filter(
      (task) =>
        task.state === 'active' &&
        !isTaskDone(task) &&
        task.estimateMinutes !== null &&
        task.estimateMinutes > 0 &&
        blockersOf(task, tasks).length === 0,
    )
    .sort(planningOrder)

  const free = freeIntervalsOf(dayStart, dayEnd, busy)
  const blocks: PlannedBlock[] = []
  const unscheduled: Task[] = []
  let load = 0
  for (const task of candidates) {
    const duration = task.estimateMinutes ?? 0
    const slot = free.find((item) => item.end - item.start >= duration)
    if (load + duration > maxDaily || !slot) {
      unscheduled.push(task)
      continue
    }
    const start = slot.start
    blocks.push({ taskId: task.id, title: task.title, start, end: start + duration })
    load += duration
    // Próximo bloco nesta janela só depois da pausa; a janela pode acabar antes disso.
    slot.start = Math.min(slot.end, start + duration + pause)
  }
  return { blocks: blocks.sort((a, b) => a.start - b.start), unscheduled }
}

/** Compromissos com horário que ocupam o dia pedido, em minutos. Dia inteiro não bloqueia a agenda. */
export function busyMinutesOn(
  events: { allDay: boolean; start: Date | null; end: Date | null }[],
  date: string,
  timeZone: string,
): BusyInterval[] {
  const busy: BusyInterval[] = []
  for (const event of events) {
    if (event.allDay || !event.start) continue
    const end = event.end ?? event.start
    const firstDay = civilDateOf(event.start, timeZone)
    const lastDay = civilDateOf(end, timeZone)
    if (date < firstDay || date > lastDay) continue
    const startMin = firstDay === date ? minutesOfDayIn(event.start, timeZone) : 0
    const endMin = lastDay === date ? minutesOfDayIn(end, timeZone) : 24 * 60
    if (endMin > startMin) busy.push({ start: startMin, end: endMin })
  }
  return busy
}
