import type { PracticeItem, PracticeKind, PracticeSession, WeekStart } from '@lifeos/contracts'
import { lastWeeks } from '@/core/work/calendar.logic'
import { addDaysTo } from '@/core/work/work.logic'

/**
 * Regras de prática (ADR-051), sem efeitos colaterais. Progresso vem das sessões: páginas e minutos
 * somados. Datas são civis (AAAA-MM-DD) no fuso do usuário, vindas de fora.
 */

/** Janela do resumo semanal, em dias que incluem hoje. */
export const WINDOW_DAYS = 7

export const KIND_LABEL: Record<PracticeKind, string> = {
  leitura: 'Leitura',
  violao: 'Violão',
}

export interface Progress {
  sessions: number
  minutes: number
  pages: number
  /** Percentual do livro lido, limitado a 100. Nulo sem total de páginas. */
  percent: number | null
  done: boolean
}

export function sessionsOf(
  sessions: readonly PracticeSession[],
  itemId: string,
): PracticeSession[] {
  return sessions.filter((session) => session.itemId === itemId)
}

/** Progresso de um item a partir das sessões dele. */
export function progressOf(
  item: Pick<PracticeItem, 'kind' | 'totalPages'>,
  sessions: readonly PracticeSession[],
): Progress {
  const minutes = sessions.reduce((sum, session) => sum + session.minutes, 0)
  const pages = sessions.reduce((sum, session) => sum + (session.pages ?? 0), 0)
  if (item.kind !== 'leitura' || item.totalPages === null) {
    return { sessions: sessions.length, minutes, pages, percent: null, done: false }
  }
  const percent = Math.min(100, Math.round((pages / item.totalPages) * 100))
  return {
    sessions: sessions.length,
    minutes,
    pages,
    percent,
    done: pages >= item.totalPages,
  }
}

/** Minutos somados de todas as sessões nos últimos `days` dias, incluindo hoje. */
export function minutesInWindow(
  sessions: readonly PracticeSession[],
  today: string,
  days: number = WINDOW_DAYS,
): number {
  const start = addDaysTo(today, -(days - 1))
  return sessions
    .filter((session) => session.date >= start && session.date <= today)
    .reduce((sum, session) => sum + session.minutes, 0)
}

/** Texto curto do progresso, pronto para a tela. */
export function progressText(
  item: Pick<PracticeItem, 'kind' | 'totalPages'>,
  progress: Progress,
): string {
  if (item.kind === 'leitura') {
    if (item.totalPages === null) return `${progress.pages} páginas lidas`
    return `${progress.pages} de ${item.totalPages} páginas (${progress.percent}%)`
  }
  const sessionsText = `${progress.sessions} ${progress.sessions === 1 ? 'sessão' : 'sessões'}`
  return `${progress.minutes} min em ${sessionsText}`
}

export interface WeekMinutes {
  from: string
  to: string
  minutes: number
}

/** Minutos de um tipo em cada uma das últimas `count` semanas, da mais antiga para a atual. */
export function weeklyMinutes(
  kind: PracticeKind,
  items: readonly Pick<PracticeItem, 'id' | 'kind'>[],
  sessions: readonly PracticeSession[],
  period: { today: string; weekStart: WeekStart; count: number },
): WeekMinutes[] {
  const ids = new Set(items.filter((item) => item.kind === kind).map((item) => item.id))
  const ofKind = sessions.filter((session) => ids.has(session.itemId))
  return lastWeeks(period.today, period.weekStart, period.count).map(({ from, to }) => ({
    from,
    to,
    minutes: ofKind
      .filter((session) => session.date >= from && session.date <= to)
      .reduce((sum, session) => sum + session.minutes, 0),
  }))
}

/** Situação da semana em relação à meta, pronta para a tela. */
export function goalText(minutes: number, goal: number | null): string {
  if (goal === null) return `${minutes} min nesta semana, sem meta definida.`
  const base = `${minutes} de ${goal} min nesta semana`
  return minutes >= goal ? `${base}: meta cumprida.` : `${base}: faltam ${goal - minutes} min.`
}
