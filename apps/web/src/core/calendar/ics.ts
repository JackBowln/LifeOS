import { zonedToUtc } from './zone'

/**
 * ICS (RFC 5545) sem dependências. Exporta eventos de dia inteiro (prazos) e com horário
 * (blocos planejados) e lê um arquivo para pré-visualização. Nada é gravado pelo app.
 */

export type IcsOutEvent =
  | { uid: string; summary: string; allDay: true; date: string }
  | { uid: string; summary: string; allDay: false; start: Date; end: Date }

const LINE_LIMIT_BYTES = 75

function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

function unescapeText(value: string): string {
  return value.replace(/\\(n|N|,|;|\\)/g, (_, char: string) =>
    char === 'n' || char === 'N' ? '\n' : char,
  )
}

/** Dobra linhas longas: no máximo 75 bytes por linha, com continuação iniciada por espaço. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder()
  const pieces: string[] = []
  let current = ''
  let bytes = 0
  let limit = LINE_LIMIT_BYTES
  for (const char of line) {
    const size = encoder.encode(char).length
    if (bytes + size > limit) {
      pieces.push(current)
      current = ''
      bytes = 0
      limit = LINE_LIMIT_BYTES - 1
    }
    current += char
    bytes += size
  }
  pieces.push(current)
  return pieces.join('\r\n ')
}

function compactDate(civilDate: string): string {
  return civilDate.replace(/-/g, '')
}

function utcStamp(instant: Date): string {
  return instant
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')
}

function nextCivilDate(civilDate: string): string {
  const [year, month, day] = civilDate.split('-').map(Number)
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + 1))
    .toISOString()
    .slice(0, 10)
}

/** Monta o arquivo ICS completo. `now` carimba DTSTAMP; use o relógio do momento da exportação. */
export function buildIcs(events: IcsOutEvent[], now: Date): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LifeOS//Calendario//PT-BR',
    'CALSCALE:GREGORIAN',
  ]
  for (const event of events) {
    lines.push('BEGIN:VEVENT', `UID:${event.uid}`, `DTSTAMP:${utcStamp(now)}`)
    lines.push(`SUMMARY:${escapeText(event.summary)}`)
    if (event.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${compactDate(event.date)}`)
      lines.push(`DTEND;VALUE=DATE:${compactDate(nextCivilDate(event.date))}`)
    } else {
      lines.push(`DTSTART:${utcStamp(event.start)}`, `DTEND:${utcStamp(event.end)}`)
    }
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(foldLine).join('\r\n') + '\r\n'
}

export interface IcsImportedEvent {
  uid: string
  title: string
  allDay: boolean
  /** Data civil (só para dia inteiro). */
  date: string | null
  start: Date | null
  end: Date | null
}

export interface IcsParseResult {
  events: IcsImportedEvent[]
  /** Eventos que não puderam ser lidos (sem início, data inválida). */
  skipped: number
}

/** Desfaz a dobra de linhas (linhas que começam com espaço ou tabulação continuam a anterior). */
function unfold(text: string): string[] {
  const out: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    if ((raw.startsWith(' ') || raw.startsWith('\t')) && out.length > 0) {
      out[out.length - 1] += raw.slice(1)
    } else if (raw.length > 0) {
      out.push(raw)
    }
  }
  return out
}

interface Property {
  name: string
  params: Record<string, string>
  value: string
}

function parseProperty(line: string): Property | null {
  const colon = line.indexOf(':')
  if (colon === -1) return null
  const [name = '', ...paramParts] = line.slice(0, colon).split(';')
  const params: Record<string, string> = {}
  for (const part of paramParts) {
    const eq = part.indexOf('=')
    if (eq > 0) params[part.slice(0, eq).toUpperCase()] = part.slice(eq + 1)
  }
  return { name: name.toUpperCase(), params, value: line.slice(colon + 1) }
}

const DATE_RE = /^(\d{4})(\d{2})(\d{2})$/
const DATETIME_RE = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/

/** Lê um valor de data/hora do ICS. Sem fuso explícito, usa o fuso padrão do usuário. */
function readDateValue(
  property: Property,
  defaultTimeZone: string,
): { allDay: boolean; date: string | null; instant: Date | null } | null {
  const value = property.value.trim()
  const date = DATE_RE.exec(value)
  if (date && (property.params.VALUE === 'DATE' || !value.includes('T'))) {
    const civil = `${date[1]}-${date[2]}-${date[3]}`
    return { allDay: true, date: civil, instant: zonedToUtc(civil, 0, defaultTimeZone) }
  }
  const dt = DATETIME_RE.exec(value)
  if (!dt) return null
  const civil = `${dt[1]}-${dt[2]}-${dt[3]}`
  const minutes = Number(dt[4]) * 60 + Number(dt[5])
  if (dt[7] === 'Z') {
    const instant = new Date(
      Date.UTC(
        Number(dt[1]),
        Number(dt[2]) - 1,
        Number(dt[3]),
        Number(dt[4]),
        Number(dt[5]),
        Number(dt[6]),
      ),
    )
    return { allDay: false, date: null, instant }
  }
  const zone = property.params.TZID ?? defaultTimeZone
  try {
    return { allDay: false, date: null, instant: zonedToUtc(civil, minutes, zone) }
  } catch {
    // Fuso desconhecido: lê como horário do fuso padrão, sem inventar conversão.
    return { allDay: false, date: null, instant: zonedToUtc(civil, minutes, defaultTimeZone) }
  }
}

/** Lê os VEVENT de um arquivo ICS. Não grava nada: o resultado é só para pré-visualização. */
export function parseIcs(text: string, defaultTimeZone: string): IcsParseResult {
  const events: IcsImportedEvent[] = []
  let skipped = 0
  let current: Property[] | null = null
  for (const line of unfold(text)) {
    const property = parseProperty(line)
    if (!property) continue
    if (property.name === 'BEGIN' && property.value.toUpperCase() === 'VEVENT') {
      current = []
    } else if (property.name === 'END' && property.value.toUpperCase() === 'VEVENT') {
      if (current) {
        const built = buildImported(current, defaultTimeZone)
        if (built) events.push(built)
        else skipped += 1
      }
      current = null
    } else if (current) {
      current.push(property)
    }
  }
  return { events, skipped }
}

function buildImported(props: Property[], defaultTimeZone: string): IcsImportedEvent | null {
  const get = (name: string) => props.find((prop) => prop.name === name)
  const start = get('DTSTART')
  if (!start) return null
  const startValue = readDateValue(start, defaultTimeZone)
  if (!startValue) return null
  const endProp = get('DTEND')
  const endValue = endProp ? readDateValue(endProp, defaultTimeZone) : null
  const uid = get('UID')?.value.trim() ?? ''
  const title = unescapeText(get('SUMMARY')?.value ?? '').trim() || '(sem título)'
  return {
    uid: unescapeText(uid) || `sem-uid-${title}`,
    title,
    allDay: startValue.allDay,
    date: startValue.date,
    start: startValue.instant,
    end: endValue?.instant ?? startValue.instant,
  }
}
