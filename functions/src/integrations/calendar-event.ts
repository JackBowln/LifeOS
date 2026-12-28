import { CALENDAR_EVENT_TITLE_MAX, type CalendarEvent } from '@lifeos/contracts'

/** Período copiado e montagem dos eventos, iguais para o Google (ADR-142) e o iCloud (ADR-143). */

export const DAY_MS = 86_400_000

/** Período copiado. Limitar o fim é o que impede um evento que se repete para sempre de vir inteiro. */
export interface SyncWindow {
  from: string
  to: string
}

export function syncWindowAt(now: Date): SyncWindow {
  return {
    from: new Date(now.getTime() - 31 * DAY_MS).toISOString(),
    to: new Date(now.getTime() + 183 * DAY_MS).toISOString(),
  }
}

function monthsOf(startMs: number, endMs: number, window: SyncWindow): string[] {
  const from = Math.max(startMs, Date.parse(window.from)) - DAY_MS
  const to = Math.min(endMs, Date.parse(window.to)) + DAY_MS
  const months: string[] = []
  const cursor = new Date(from)
  cursor.setUTCDate(1)
  cursor.setUTCHours(0, 0, 0, 0)
  while (cursor.getTime() <= to) {
    months.push(cursor.toISOString().slice(0, 7))
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }
  return months
}

/** Datas civis quando é dia inteiro; senão, instantes. Nulo quando é inválido ou fica fora do período. */
export function calendarEvent(
  input: { id: string; title: string | undefined; allDay: boolean; start: string; end: string },
  window: SyncWindow,
): CalendarEvent | null {
  const startMs = Date.parse(input.start)
  const endMs = Date.parse(input.end)
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return null
  if (endMs < Date.parse(window.from) || startMs > Date.parse(window.to)) return null
  const common = {
    id: input.id,
    title: input.title?.trim().slice(0, CALENDAR_EVENT_TITLE_MAX) || 'Sem título',
    months: monthsOf(startMs, endMs, window),
  }
  return input.allDay
    ? { ...common, allDay: true, start: input.start, end: input.end }
    : {
        ...common,
        allDay: false,
        start: new Date(startMs).toISOString(),
        end: new Date(endMs).toISOString(),
      }
}
