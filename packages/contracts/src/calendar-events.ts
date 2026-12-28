import { z } from 'zod'
import { CivilDateSchema, TimeZoneSchema, UtcInstantSchema } from './primitives'

/**
 * Eventos de calendários externos, só leitura: Google (ADR-142) e iCloud (ADR-143). O servidor copia o
 * mínimo para a conta; o cliente lê e nunca grava. Convidados, local e descrição não são guardados.
 */

/** Coleção de cada calendário em users/{uid}. */
export const CALENDAR_COLLECTIONS = {
  'google-calendar': 'googleEvents',
  icloud: 'icloudEvents',
} as const
export type CalendarProvider = keyof typeof CALENDAR_COLLECTIONS

/** Só eventos de agendas da própria pessoa. É o menor escopo que lê título e horário. */
export const GOOGLE_CALENDAR_SCOPE =
  'https://www.googleapis.com/auth/calendar.events.owned.readonly'

export const CALENDAR_EVENT_TITLE_MAX = 300

const base = {
  id: z.string().min(1).max(1024),
  title: z.string().min(1).max(CALENDAR_EVENT_TITLE_MAX),
  /** Meses AAAA-MM em que o evento pode aparecer, com um dia de folga para o fuso. Serve à consulta. */
  months: z.array(z.string().regex(/^\d{4}-\d{2}$/)).max(24),
}

export const CalendarEventSchema = z.discriminatedUnion('allDay', [
  /** Dia inteiro: datas civis, com o fim exclusivo, como no Google. */
  z.object({ ...base, allDay: z.literal(true), start: CivilDateSchema, end: CivilDateSchema }),
  z.object({ ...base, allDay: z.literal(false), start: UtcInstantSchema, end: UtcInstantSchema }),
])
export type CalendarEvent = z.infer<typeof CalendarEventSchema>

/** Idade a partir da qual abrir o Calendário pede uma leitura nova. */
export const CALENDAR_SYNC_STALE_MS = 10 * 60_000

/**
 * Conexão com o iCloud (ADR-143). Só aceita o formato da senha de app: 16 letras, com ou sem hífens. A
 * senha principal da Apple tem pelo menos um número, então é recusada antes de sair do aparelho.
 */
export const ConnectICloudInputSchema = z.object({
  email: z.email('Informe o e-mail da sua conta Apple').max(120),
  password: z
    .string()
    .max(40)
    .transform((value) => value.replace(/[\s-]/g, '').toLowerCase())
    .refine(
      (value) => /^[a-z]{16}$/.test(value),
      'A senha de app tem 16 letras. Não use a sua senha da Apple.',
    )
    .transform((value) => value.match(/.{4}/g)!.join('-')),
})
export type ConnectICloudInput = z.output<typeof ConnectICloudInputSchema>

/** O fuso serve aos eventos sem fuso próprio, que valem no horário de quem olha. */
export const SyncICloudInputSchema = z.object({ timeZone: TimeZoneSchema })
