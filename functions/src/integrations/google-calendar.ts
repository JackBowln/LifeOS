import { z } from 'zod'
import { GOOGLE_CALENDAR_SCOPE, GOOGLE_EVENT_TITLE_MAX, type GoogleEvent } from '@lifeos/contracts'
import type { HttpRequest } from './providers'

/**
 * Google Calendar, só leitura (ADR-142). Funções puras: montam as requisições e traduzem as respostas.
 * Quem chama passa os valores e executa. Referência: Calendar API v3, events.list.
 */

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const FORM = { 'Content-Type': 'application/x-www-form-urlencoded' }
const DAY_MS = 86_400_000

interface GoogleClient {
  clientId: string
  clientSecret: string
}

export function googleAuthorizeUrl(input: {
  clientId: string
  redirectUri: string
  state: string
}): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.searchParams.set('client_id', input.clientId)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('redirect_uri', input.redirectUri)
  url.searchParams.set('state', input.state)
  url.searchParams.set('scope', GOOGLE_CALENDAR_SCOPE)
  // `offline` pede o token de renovação; ele só volta em toda conexão com o consentimento repetido.
  url.searchParams.set('access_type', 'offline')
  url.searchParams.set('prompt', 'consent select_account')
  return url.toString()
}

const form = (url: string, fields: Record<string, string>): HttpRequest => ({
  url,
  method: 'POST',
  headers: FORM,
  body: new URLSearchParams(fields).toString(),
})

export function googleTokenRequest(
  input: GoogleClient & { code: string; redirectUri: string },
): HttpRequest {
  return form(TOKEN_URL, {
    grant_type: 'authorization_code',
    code: input.code,
    redirect_uri: input.redirectUri,
    client_id: input.clientId,
    client_secret: input.clientSecret,
  })
}

export function googleRefreshRequest(input: GoogleClient & { refreshToken: string }): HttpRequest {
  return form(TOKEN_URL, {
    grant_type: 'refresh_token',
    refresh_token: input.refreshToken,
    client_id: input.clientId,
    client_secret: input.clientSecret,
  })
}

export function googleRevokeRequest(token: string): HttpRequest {
  return form('https://oauth2.googleapis.com/revoke', { token })
}

// ---------- Leitura ----------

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

/** O token incremental fica preso ao período inicial: uma vez por mês, lê tudo para o período andar. */
const FULL_SYNC_EVERY_MS = 30 * DAY_MS
export function needsFullSync(fullSyncAt: string | undefined, now: Date): boolean {
  const age = now.getTime() - Date.parse(fullSyncAt ?? '')
  return !(age < FULL_SYNC_EVERY_MS)
}

/** A leitura incremental repete os mesmos parâmetros, sem o período: o Google recusa os dois juntos. */
export function googleEventsUrl(input: {
  window: SyncWindow
  syncToken?: string | undefined
  pageToken?: string | undefined
}): string {
  const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events')
  url.searchParams.set('singleEvents', 'true')
  url.searchParams.set('maxResults', '2500')
  // Com 1, só vem a própria pessoa: serve para saber se ela recusou, sem baixar os convidados.
  url.searchParams.set('maxAttendees', '1')
  url.searchParams.set(
    'fields',
    'summary,nextPageToken,nextSyncToken,items(id,status,summary,start,end,eventType,attendees(self,responseStatus))',
  )
  if (input.syncToken) {
    url.searchParams.set('syncToken', input.syncToken)
  } else {
    url.searchParams.set('timeMin', input.window.from)
    url.searchParams.set('timeMax', input.window.to)
  }
  if (input.pageToken) url.searchParams.set('pageToken', input.pageToken)
  return url.toString()
}

const Moment = z.object({ date: z.iso.date().optional(), dateTime: z.string().optional() })
const Item = z.object({
  id: z.string().min(1).max(1024),
  status: z.string().optional(),
  summary: z.string().optional(),
  start: Moment.optional(),
  end: Moment.optional(),
  eventType: z.string().optional(),
  attendees: z
    .array(z.object({ self: z.boolean().optional(), responseStatus: z.string().optional() }))
    .optional(),
})
const Page = z.object({
  /** Nome da agenda principal: por padrão, o e-mail da conta. */
  summary: z.string().optional(),
  nextPageToken: z.string().optional(),
  nextSyncToken: z.string().optional(),
  items: z.array(z.unknown()).default([]),
})

export interface GooglePage {
  account: string | null
  nextPageToken: string | undefined
  nextSyncToken: string | undefined
  events: GoogleEvent[]
  /** Cancelados, recusados, movidos para fora do período ou que não são compromissos. */
  removed: string[]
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

function eventOf(item: z.infer<typeof Item>, window: SyncWindow): GoogleEvent | null {
  if (item.status === 'cancelled' || item.eventType === 'workingLocation') return null
  if (item.attendees?.some((person) => person.self && person.responseStatus === 'declined')) {
    return null
  }
  const allDay = Boolean(item.start?.date && item.end?.date)
  const startMs = Date.parse((allDay ? item.start?.date : item.start?.dateTime) ?? '')
  const endMs = Date.parse((allDay ? item.end?.date : item.end?.dateTime) ?? '')
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return null
  if (endMs < Date.parse(window.from) || startMs > Date.parse(window.to)) return null
  const common = {
    id: item.id,
    title: item.summary?.trim().slice(0, GOOGLE_EVENT_TITLE_MAX) || 'Sem título',
    months: monthsOf(startMs, endMs, window),
  }
  return allDay
    ? { ...common, allDay: true, start: item.start!.date!, end: item.end!.date! }
    : {
        ...common,
        allDay: false,
        start: new Date(startMs).toISOString(),
        end: new Date(endMs).toISOString(),
      }
}

/** Nulo quando a resposta não tem o formato esperado. */
export function parseGooglePage(body: unknown, window: SyncWindow): GooglePage | null {
  const page = Page.safeParse(body)
  if (!page.success) return null
  const events: GoogleEvent[] = []
  const removed: string[] = []
  for (const raw of page.data.items) {
    const item = Item.safeParse(raw)
    if (!item.success) continue
    const event = eventOf(item.data, window)
    if (event) events.push(event)
    else removed.push(item.data.id)
  }
  return {
    account: page.data.summary?.slice(0, 120) || null,
    nextPageToken: page.data.nextPageToken,
    nextSyncToken: page.data.nextSyncToken,
    events,
    removed,
  }
}

/** O Google usa 403 tanto para limite de uso quanto para acesso negado; o motivo vem no corpo. */
export function isGoogleRateLimit(status: number | undefined, body: string): boolean {
  return status === 429 || (status === 403 && /rateLimitExceeded|quotaExceeded/i.test(body))
}
