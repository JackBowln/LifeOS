import type { FocusSession } from '@lifeos/contracts'
import { addDaysTo, todayIn } from '@/core/work/work.logic'

/**
 * Regras de foco e pausas (ADR-046), sem efeitos colaterais. O tempo sai de instantes (ISO) e do
 * acumulado gravado, nunca de contagem de ticks. Por isso o cronômetro fica certo depois de
 * recarregar a página, fechar o app ou suspender o aparelho.
 */

type Timed = Pick<FocusSession, 'plannedMinutes' | 'elapsedSeconds' | 'runningSince' | 'status'>

/** Duração planejada do bloco, em segundos. */
export function plannedSeconds(session: Pick<FocusSession, 'plannedMinutes'>): number {
  return session.plannedMinutes * 60
}

/** Segundos registrados até `now`: o acumulado, mais a corrida atual quando a sessão está correndo. */
export function recordedSeconds(session: Timed, now: Date): number {
  const running = session.runningSince
    ? Math.max(0, Math.floor((now.getTime() - Date.parse(session.runningSince)) / 1000))
    : 0
  return session.elapsedSeconds + running
}

/** Segundos que faltam até o fim do bloco planejado. */
export function remainingSeconds(session: Timed, now: Date): number {
  return Math.max(0, plannedSeconds(session) - recordedSeconds(session, now))
}

/** Instante em que a corrida atual chega ao fim do bloco. Nulo quando a sessão não está correndo. */
export function dueAt(session: Timed): Date | null {
  if (session.status !== 'running' || !session.runningSince) return null
  const left = plannedSeconds(session) - session.elapsedSeconds
  return new Date(Date.parse(session.runningSince) + left * 1000)
}

/** Verdadeiro quando a corrida já passou do fim do bloco e precisa ser encerrada. */
export function isDue(session: Timed, now: Date): boolean {
  const end = dueAt(session)
  return end !== null && now.getTime() >= end.getTime()
}

/** Tempo somado dos ajustes manuais, em segundos (pode ser negativo). */
export function adjustmentSeconds(session: Pick<FocusSession, 'adjustments'>): number {
  return session.adjustments.reduce((total, adjustment) => total + adjustment.seconds, 0)
}

/** Tempo de foco registrado: gravado, mais ajustes. Nunca negativo. */
export function actualSeconds(session: FocusSession, now: Date): number {
  return Math.max(0, recordedSeconds(session, now) + adjustmentSeconds(session))
}

/** Mostra o restante como mm:ss, ou h:mm:ss a partir de uma hora. */
export function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  const pad = (value: number) => String(value).padStart(2, '0')
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${pad(minutes)}:${pad(secs)}`
}

export function formatMinutes(seconds: number): string {
  return `${Math.floor(seconds / 60)} min`
}

export const KIND_LABEL = { focus: 'Foco', break: 'Pausa' } as const

export const STATUS_LABEL = {
  running: 'Em andamento',
  paused: 'Pausado',
  completed: 'Concluído',
  cancelled: 'Cancelado',
} as const

/** Sessões que contam no resumo: foco encerrado (concluído ou cancelado com tempo registrado). */
function countsInSummary(session: FocusSession): boolean {
  return (
    session.kind === 'focus' && (session.status === 'completed' || session.status === 'cancelled')
  )
}

export interface FocusSummary {
  todaySeconds: number
  todaySessions: number
  /** Dias recentes em ordem crescente, com o tempo de foco de cada um. */
  days: { date: string; seconds: number }[]
}

/**
 * Resumo do foco: o dia de hoje e os últimos `days` dias, no fuso informado. Um registro conta no
 * dia em que terminou (ou começou, se ainda não terminou).
 */
export function focusSummary(
  sessions: FocusSession[],
  now: Date,
  timeZone: string,
  days = 7,
): FocusSummary {
  const today = todayIn(timeZone, now)
  const buckets = new Map<string, number>()
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    buckets.set(addDaysTo(today, -offset), 0)
  }
  let todaySeconds = 0
  let todaySessions = 0
  for (const session of sessions) {
    if (!countsInSummary(session)) continue
    const day = todayIn(timeZone, new Date(session.endedAt ?? session.startedAt))
    const seconds = actualSeconds(session, now)
    if (day === today) {
      todaySeconds += seconds
      todaySessions += 1
    }
    if (buckets.has(day)) buckets.set(day, (buckets.get(day) ?? 0) + seconds)
  }
  return {
    todaySeconds,
    todaySessions,
    days: [...buckets].map(([date, seconds]) => ({ date, seconds })),
  }
}

/** Foco registrado entre duas datas civis, com as duas pontas. Conta no mesmo dia que o resumo. */
export function focusBetween(
  sessions: FocusSession[],
  now: Date,
  timeZone: string,
  from: string,
  to: string,
): { seconds: number; sessions: number } {
  const inRange = sessions.filter((session) => {
    if (!countsInSummary(session)) return false
    const day = todayIn(timeZone, new Date(session.endedAt ?? session.startedAt))
    return day >= from && day <= to
  })
  return {
    seconds: inRange.reduce((total, session) => total + actualSeconds(session, now), 0),
    sessions: inRange.length,
  }
}

export interface FocusTotal {
  id: string
  title: string
  seconds: number
}

export interface FocusGroup extends FocusTotal {
  kind: 'project' | 'task'
  /** Parte do tempo do projeto que veio de cada tarefa. Já está em `seconds`; não some de novo. */
  tasks: FocusTotal[]
}

export interface FocusByLink {
  totalSeconds: number
  unlinkedSeconds: number
  groups: FocusGroup[]
}

/**
 * Tempo de foco por projeto, ou por tarefa sem projeto. Cada sessão entra em um grupo só, então os
 * grupos mais o tempo sem ligação somam exatamente o total. O nome é o da sessão mais recente.
 */
export function focusByLink(sessions: FocusSession[], now: Date): FocusByLink {
  const result: FocusByLink = { totalSeconds: 0, unlinkedSeconds: 0, groups: [] }
  const groups = new Map<string, FocusGroup>()
  const newestFirst = sessions
    .filter(countsInSummary)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  for (const session of newestFirst) {
    const seconds = actualSeconds(session, now)
    result.totalSeconds += seconds
    const { task = null, project = null } = session.link ?? {}
    const owner = project ?? task
    if (!owner) {
      result.unlinkedSeconds += seconds
      continue
    }
    const kind = project ? 'project' : 'task'
    const key = `${kind}:${owner.id}`
    const group = groups.get(key) ?? { ...owner, kind, seconds: 0, tasks: [] }
    groups.set(key, group)
    group.seconds += seconds
    if (!project || !task) continue
    const known = group.tasks.find((item) => item.id === task.id)
    if (known) known.seconds += seconds
    else group.tasks.push({ ...task, seconds })
  }
  const bySeconds = (a: FocusTotal, b: FocusTotal) => b.seconds - a.seconds
  result.groups = [...groups.values()].sort(bySeconds)
  for (const group of result.groups) group.tasks.sort(bySeconds)
  return result
}

/** Ajuste manual só faz sentido depois que a sessão terminou. */
export function canAdjust(session: Pick<FocusSession, 'status'>): boolean {
  return session.status === 'completed' || session.status === 'cancelled'
}
