import { z } from 'zod'
import { CivilDateSchema, UtcInstantSchema } from './primitives'

/**
 * Eventos do Google Calendar (ADR-142), só leitura. O servidor copia o mínimo para
 * users/{uid}/googleEvents; o cliente lê e nunca grava. Convidados, local e descrição não são guardados.
 */

/** Só eventos de agendas da própria pessoa. É o menor escopo que lê título e horário. */
export const GOOGLE_CALENDAR_SCOPE =
  'https://www.googleapis.com/auth/calendar.events.owned.readonly'

export const GOOGLE_EVENT_TITLE_MAX = 300

const base = {
  id: z.string().min(1).max(1024),
  title: z.string().min(1).max(GOOGLE_EVENT_TITLE_MAX),
  /** Meses AAAA-MM em que o evento pode aparecer, com um dia de folga para o fuso. Serve à consulta. */
  months: z.array(z.string().regex(/^\d{4}-\d{2}$/)).max(24),
}

export const GoogleEventSchema = z.discriminatedUnion('allDay', [
  /** Dia inteiro: datas civis, com o fim exclusivo, como no Google. */
  z.object({ ...base, allDay: z.literal(true), start: CivilDateSchema, end: CivilDateSchema }),
  z.object({ ...base, allDay: z.literal(false), start: UtcInstantSchema, end: UtcInstantSchema }),
])
export type GoogleEvent = z.infer<typeof GoogleEventSchema>

/** Idade a partir da qual abrir o Calendário pede uma leitura nova. */
export const GOOGLE_SYNC_STALE_MS = 10 * 60_000
