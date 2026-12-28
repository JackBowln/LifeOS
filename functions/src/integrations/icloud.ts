import { createHash } from 'node:crypto'
import { XMLParser } from 'fast-xml-parser'
import ICAL from 'ical.js'
import type { CalendarEvent } from '@lifeos/contracts'
import { calendarEvent, type SyncWindow } from './calendar-event'

/**
 * iCloud por CalDAV (RFC 4791), só leitura (ADR-143). Funções puras: montam os pedidos e traduzem as
 * respostas. Quem chama executa.
 */

export const ICLOUD_ROOT = 'https://caldav.icloud.com/'

export interface DavRequest {
  url: string
  method: 'PROPFIND' | 'REPORT'
  headers: Record<string, string>
  body: string
}

const NAMESPACES =
  'xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:s="http://calendarserver.org/ns/"'

function dav(method: DavRequest['method'], url: string, depth: 0 | 1, body: string): DavRequest {
  return {
    url,
    method,
    headers: { 'Content-Type': 'application/xml; charset=utf-8', Depth: String(depth) },
    body: `<?xml version="1.0" encoding="utf-8"?>${body}`,
  }
}

const propfind = (url: string, depth: 0 | 1, props: string) =>
  dav('PROPFIND', url, depth, `<d:propfind ${NAMESPACES}><d:prop>${props}</d:prop></d:propfind>`)

export const principalRequest = () => propfind(ICLOUD_ROOT, 0, '<d:current-user-principal/>')

export const homeRequest = (principal: string) =>
  propfind(principal, 0, '<c:calendar-home-set/><c:calendar-user-address-set/>')

export const calendarsRequest = (home: string) =>
  propfind(home, 1, '<d:resourcetype/><c:supported-calendar-component-set/><s:getctag/>')

const compact = (iso: string) => iso.replace(/[-:]|\.\d{3}/g, '')

export const eventsRequest = (calendar: string, window: SyncWindow) =>
  dav(
    'REPORT',
    calendar,
    1,
    `<c:calendar-query ${NAMESPACES}><d:prop><c:calendar-data/></d:prop><c:filter>` +
      '<c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT">' +
      `<c:time-range start="${compact(window.from)}" end="${compact(window.to)}"/>` +
      '</c:comp-filter></c:comp-filter></c:filter></c:calendar-query>',
  )

/**
 * Endereço devolvido pelo servidor, que muda de máquina por conta (pNN-caldav.icloud.com). A senha vai
 * em todo pedido, então qualquer endereço fora do iCloud é recusado.
 */
export function icloudUrl(href: string, base: string): string | null {
  if (!URL.canParse(href, base)) return null
  const url = new URL(href, base)
  const trusted = url.protocol === 'https:' && url.port === '' && !url.username && !url.password
  return trusted && url.hostname.endsWith('.icloud.com') ? url.href : null
}

// ---------- Respostas XML ----------

type Node = Record<string, unknown>

const parser = new XMLParser({
  removeNSPrefix: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  parseTagValue: false,
  // Sem isto, o fim de linha `&#13;` fica no texto e estraga cada linha do iCalendar.
  htmlEntities: true,
  isArray: (name) => ['response', 'propstat', 'comp', 'href'].includes(name),
})

const node = (value: unknown): Node =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Node) : {}
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
/** Texto de um elemento, com ou sem atributos. */
const text = (value: unknown): string => {
  const found = typeof value === 'string' ? value : node(value)['#text']
  return typeof found === 'string' ? found.trim() : ''
}
const hrefs = (value: unknown): string[] => list(node(value)['href']).map(text).filter(Boolean)

/** Endereço e propriedades encontradas de cada item. Nulo quando a resposta não é um multistatus. */
function multistatus(xml: string): { href: string; prop: Node }[] | null {
  let root: Node
  try {
    root = node(parser.parse(xml))
  } catch {
    return null
  }
  if (!('multistatus' in root)) return null
  return list(node(root['multistatus'])['response']).map((entry) => {
    const found = list(node(entry)['propstat'])
      .map(node)
      .filter((propstat) => /\s200\b/.test(text(propstat['status'])))
    return {
      href: hrefs(entry)[0] ?? '',
      prop: Object.assign({}, ...found.map((propstat) => node(propstat['prop']))) as Node,
    }
  })
}

export function parsePrincipal(xml: string): string | null {
  const href = hrefs(multistatus(xml)?.[0]?.prop['current-user-principal'])[0]
  return href ? icloudUrl(href, ICLOUD_ROOT) : null
}

/** Pasta dos calendários e os e-mails da pessoa, que servem para achar convites recusados. */
export function parseHome(
  xml: string,
  principal: string,
): { home: string; addresses: string[] } | null {
  const prop = multistatus(xml)?.[0]?.prop
  const href = hrefs(prop?.['calendar-home-set'])[0]
  const home = href ? icloudUrl(href, principal) : null
  if (!home) return null
  const addresses = hrefs(prop?.['calendar-user-address-set'])
    .filter((address) => /^mailto:/i.test(address))
    .map((address) => address.toLowerCase())
  return { home, addresses }
}

export interface ICloudCalendar {
  url: string
  /** Muda quando algo no calendário muda. Vazio quando o servidor não informa. */
  tag: string
}

/** Calendários de eventos. Listas de lembretes e caixas de convites ficam de fora. */
export function parseCalendars(xml: string, home: string): ICloudCalendar[] | null {
  const items = multistatus(xml)
  if (!items) return null
  return items.flatMap(({ href, prop }) => {
    const url = icloudUrl(href, home)
    if (!url || !('calendar' in node(prop['resourcetype']))) return []
    const kinds = list(node(prop['supported-calendar-component-set'])['comp']).map(
      (comp) => node(comp)['@name'],
    )
    if (kinds.length > 0 && !kinds.includes('VEVENT')) return []
    return [{ url, tag: text(prop['getctag']) }]
  })
}

/** Arquivos iCalendar de um calendário. Nulo quando a resposta não tem o formato esperado. */
export function parseCalendarData(xml: string): string[] | null {
  return (
    multistatus(xml)
      ?.map(({ prop }) => text(prop['calendar-data']))
      .filter(Boolean) ?? null
  )
}

// ---------- iCalendar ----------

/** Deslocamento do fuso naquele instante, em milissegundos. */
function offsetMs(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(instant)
  const at = (type: string) => Number(parts.find((part) => part.type === type)?.value)
  const wall = Date.UTC(
    at('year'),
    at('month') - 1,
    at('day'),
    at('hour'),
    at('minute'),
    at('second'),
  )
  return wall - Math.floor(instant / 1000) * 1000
}

function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name })
    return true
  } catch {
    return false
  }
}

/** Data civil, ou instante. Horário sem fuso conhecido vale no fuso da pessoa. */
function momentOf(time: ICAL.Time, tzid: string | undefined, timeZone: string): string {
  if (time.isDate) return time.toString()
  if (time.zone && time.zone !== ICAL.Timezone.localTimezone) {
    return new Date(time.toUnixTime() * 1000).toISOString()
  }
  const zone = tzid && isTimeZone(tzid) ? tzid : timeZone
  const wall = Date.UTC(time.year, time.month - 1, time.day, time.hour, time.minute, time.second)
  // Duas passagens acertam o deslocamento perto da troca de horário.
  const first = wall - offsetMs(wall, zone)
  return new Date(wall - offsetMs(first, zone)).toISOString()
}

/** Repetições percorridas por evento: 50 anos de um evento diário. Impede uma regra sem fim de travar. */
const OCCURRENCES_MAX = 20_000

const eventId = (uid: string, occurrence: string) =>
  createHash('sha256').update(`${uid}\n${occurrence}`).digest('hex').slice(0, 40)

function isHidden(component: ICAL.Component, addresses: readonly string[]): boolean {
  if (String(component.getFirstPropertyValue('status')).toUpperCase() === 'CANCELLED') return true
  return component
    .getAllProperties('attendee')
    .some(
      (attendee) =>
        String(attendee.getParameter('partstat')).toUpperCase() === 'DECLINED' &&
        addresses.includes(String(attendee.getFirstValue()).toLowerCase()),
    )
}

/**
 * Eventos de um arquivo dentro do período, com as repetições desdobradas. O desdobramento é feito aqui
 * porque a Apple não documenta se o servidor dela o faz. Arquivo ilegível vira lista vazia.
 */
export function parseICloudEvents(
  ics: string,
  context: { window: SyncWindow; timeZone: string; addresses: readonly string[] },
): CalendarEvent[] {
  try {
    return expand(ICAL.Component.fromString(ics), context)
  } catch {
    return []
  }
}

function expand(
  root: ICAL.Component,
  { window, timeZone, addresses }: Parameters<typeof parseICloudEvents>[1],
): CalendarEvent[] {
  const events: CalendarEvent[] = []
  const components = root.getAllSubcomponents('vevent')
  const add = (component: ICAL.Component, occurrence: string, start: ICAL.Time, end: ICAL.Time) => {
    const tzid = component.getFirstProperty('dtstart')?.getFirstParameter('tzid')
    const endTzid = component.getFirstProperty('dtend')?.getFirstParameter('tzid') ?? tzid
    const title = component.getFirstPropertyValue('summary')
    const event = calendarEvent(
      {
        id: eventId(String(component.getFirstPropertyValue('uid')), occurrence),
        title: typeof title === 'string' ? title : undefined,
        allDay: start.isDate,
        start: momentOf(start, tzid, timeZone),
        end: momentOf(end, endTzid, timeZone),
      },
      window,
    )
    if (event) events.push(event)
  }

  // Ocorrências alteradas vêm em componentes próprios e substituem a data original da série.
  const changed = new Set<string>()
  for (const component of components) {
    const original = component.getFirstPropertyValue('recurrence-id')
    if (!original) continue
    changed.add(original.toString())
    if (isHidden(component, addresses)) continue
    const event = new ICAL.Event(component)
    add(component, original.toString(), event.startDate, event.endDate)
  }

  for (const component of components) {
    if (component.hasProperty('recurrence-id') || isHidden(component, addresses)) continue
    const event = new ICAL.Event(component)
    if (!event.isRecurring()) {
      add(component, '', event.startDate, event.endDate)
      continue
    }
    const { duration } = event
    const iterator = event.iterator()
    for (let count = 0; count < OCCURRENCES_MAX; count += 1) {
      const start = iterator.next()
      if (!start) break
      const tzid = component.getFirstProperty('dtstart')?.getFirstParameter('tzid')
      if (Date.parse(momentOf(start, tzid, timeZone)) > Date.parse(window.to)) break
      if (changed.has(start.toString())) continue
      const end = start.clone()
      end.addDuration(duration)
      add(component, start.toString(), start, end)
    }
  }
  return events
}

/** Identifica o conteúdo lido. Igual ao anterior, nada mudou. Vazio quando algum calendário não informa. */
export function calendarsFingerprint(calendars: ICloudCalendar[], timeZone: string): string {
  if (calendars.some((calendar) => !calendar.tag)) return ''
  const lines = calendars.map(({ url, tag }) => `${url} ${tag}`).sort()
  return createHash('sha256')
    .update([timeZone, ...lines].join('\n'))
    .digest('hex')
}
