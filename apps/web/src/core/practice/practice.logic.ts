import type { PracticeItem, PracticeKind, PracticeSession } from '@lifeos/contracts'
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
