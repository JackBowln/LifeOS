import {
  CivilDateSchema,
  SCHEDULE_NOTE_MAX,
  searchKeyOf,
  type ScheduleEntry,
  type ScheduleKind,
} from '@lifeos/contracts'

/**
 * Lê períodos de um texto ou de uma planilha por regras fixas (ADR-123): nada sai do aparelho e
 * nada é gravado aqui. O que não se entende com certeza é devolvido com o motivo, nunca adivinhado.
 */
export const IMPORT_ROWS_MAX = 200

export interface ImportedPeriod {
  line: number
  source: string
  kind: ScheduleKind
  startDate: string
  endDate: string
  note: string
  /** Nome escrito na linha, se houver. */
  person: string
  /** O nome escrito não é o de quem importa. */
  other: boolean
  duplicate: boolean
}
export interface UnreadLine {
  line: number
  source: string
  reason: string
}
export interface SchedulePlan {
  periods: ImportedPeriod[]
  unread: UnreadLine[]
}

const MONTHS =
  'janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro'
const MONTH_LIST = MONTHS.split('|')
const DATE = new RegExp(
  [
    String.raw`(?<y>\d{4})-(?<m>\d{1,2})-(?<d>\d{1,2})(?!\d)`,
    String.raw`(?<d2>\d{1,2})[/.](?<m2>\d{1,2})(?:[/.](?<y2>\d{4}|\d{2}))?(?!\d)`,
    String.raw`(?<d4>\d{1,2})-(?<m4>\d{1,2})-(?<y4>\d{4})(?!\d)`,
    String.raw`(?<d3>\d{1,2})[ºo]?\s+(?:de\s+)?(?<m3>${MONTHS})(?:\s+(?:de\s+)?(?<y3>\d{4}))?`,
  ]
    .map((part) => `(?<!\\d)${part}`)
    .join('|'),
  'g',
)
/** Só o dia antes de uma data completa: "24 a 26/12". */
const DAY_BEFORE = /(?<![\d/.-])(\d{1,2})\s*(?:a|ate|-|–)\s*$/
const JOINS = /^\s*(?:,?\s*(?:a|ate|-|–|ao)(?:\s+(?:o\s+)?dia)?)\s*$/
const WEEKDAY =
  /\b(?:segunda|terca|quarta|quinta|sexta)(?:-feira)?\b|\b(?:sabado|domingo|seg|ter|qua|qui|sex|sab|dom)\b/g
const OFF = /\b(?:folgas?|ferias|livre|feriado|descanso)\b/g
const WORK = /\b(?:trabalh\w*|turno|plantao|servico|escala)\b/g
const NOT_WORK = /\b(?:nao|sem)\s+(?:vou\s+|tenho\s+)?trabalh\w*/g
const FILLER = /\b(?:de|do|da|dia|dias|no|em|das|dos|nos|a|e|o|ate|entre)\b/g

interface FoundDate {
  day: number
  month: number
  year: number | null
}

/** Mesmo comprimento do original: tira acento e caixa sem mudar as posições. */
function fold(text: string): string {
  return [...text.normalize('NFC')]
    .map((char) => (char.length > 1 ? char : char.normalize('NFD').charAt(0).toLowerCase()))
    .join('')
}

const pad = (value: number) => String(value).padStart(2, '0')
const iso = (date: FoundDate, year: number) => `${year}-${pad(date.month)}-${pad(date.day)}`
const isDate = (value: string) => CivilDateSchema.safeParse(value).success

/** Sem ano escrito, vale o ano que deixa o início mais perto de hoje. */
function nearestYear(date: FoundDate, today: string): number {
  const base = Number(today.slice(0, 4))
  const distance = (year: number) => Math.abs(Date.parse(iso(date, year)) - Date.parse(today))
  return [base - 1, base, base + 1]
    .filter((year) => isDate(iso(date, year)))
    .reduce((best, year) => (distance(year) < distance(best) ? year : best), base)
}

function rangeOf(start: FoundDate, end: FoundDate, today: string): [string, string] | null {
  let first: number
  let last: number
  if (start.year !== null) {
    first = start.year
    last = end.year ?? (iso(end, first) < iso(start, first) ? first + 1 : first)
  } else if (end.year !== null) {
    last = end.year
    first = iso(start, last) > iso(end, last) ? last - 1 : last
  } else {
    first = nearestYear(start, today)
    last = iso(end, first) < iso(start, first) ? first + 1 : first
  }
  const range: [string, string] = [iso(start, first), iso(end, last)]
  return range.every(isDate) ? range : null
}

function kindOf(folded: string): ScheduleKind | null {
  const withoutDenial = folded.replace(NOT_WORK, ' ')
  const off = withoutDenial !== folded || folded.search(OFF) >= 0
  const work = withoutDenial.search(WORK) >= 0
  if (off && work) return null
  return work ? 'trabalho' : 'folga'
}

/** O que sobra de um trecho depois de tirar tipo, dia da semana, ligações e pontuação das pontas. */
function leftover(original: string): string {
  let text = original
  for (const pattern of [NOT_WORK, OFF, WORK, WEEKDAY]) {
    const folded = fold(text)
    for (const match of [...folded.matchAll(pattern)].reverse())
      text = `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`
  }
  const trimmed = text.replace(/\s+/g, ' ').replace(/^[\s\p{P}|]+|[\s\p{P}|]+$/gu, '')
  // Só ligações ("de", "dia") ou numeração de lista: não é nome nem nota.
  return /\p{L}/u.test(fold(trimmed).replace(FILLER, '')) ? trimmed : ''
}

type Read = Omit<ImportedPeriod, 'line' | 'source' | 'other' | 'duplicate'> | string

/** Lê uma linha livre. Devolve o período ou o motivo de não ter entendido. */
function readLine(source: string, today: string): Read {
  const text = source.normalize('NFC')
  const folded = fold(text)
  const matches = [...folded.matchAll(DATE)]
  const [one, two] = matches
  if (!one) return 'Não encontrei uma data'
  if (matches.length > 2) return 'Mais de duas datas: escreva um período por linha'
  const found = matches.map(({ groups: g = {} }) => {
    const year = g.y ?? g.y2 ?? g.y4 ?? g.y3
    return {
      day: Number(g.d ?? g.d2 ?? g.d4 ?? g.d3),
      month: g.m3 ? MONTH_LIST.indexOf(g.m3) + 1 : Number(g.m ?? g.m2 ?? g.m4),
      year: year === undefined ? null : year.length === 2 ? 2000 + Number(year) : Number(year),
    }
  }) as [FoundDate, FoundDate?]
  let from = one.index
  const until = (two ?? one).index + (two ?? one)[0].length
  let start = found[0]
  const end = found[1] ?? found[0]
  if (two) {
    if (!JOINS.test(folded.slice(one.index + one[0].length, two.index)))
      return 'Duas datas sem "a" ou "até" entre elas: escreva um período por linha'
  } else {
    const before = DAY_BEFORE.exec(folded.slice(0, from))
    if (before) {
      from = before.index
      start = { ...end, day: Number(before[1]) }
      if (start.day > end.day) return 'O último dia vem antes do primeiro'
    }
  }
  // Outro número de dia solto ("24, 25 e 26/12") mudaria o sentido do período.
  if (/\d\s*(?:,|e|\/)\s*$/.test(folded.slice(0, from)))
    return 'Vários dias soltos: escreva um período por linha'
  const range = rangeOf(start, end, today)
  if (!range) return 'Data inexistente'
  if (range[1] < range[0]) return 'O último dia vem antes do primeiro'
  const kind = kindOf(folded)
  if (!kind) return 'Fala de folga e de trabalho na mesma linha'
  return {
    kind,
    startDate: range[0],
    endDate: range[1],
    person: leftover(text.slice(0, from)),
    note: leftover(text.slice(until)).slice(0, SCHEDULE_NOTE_MAX),
  }
}

const COLUMNS = {
  start: ['inicio', 'data inicial', 'data de inicio', 'primeiro dia', 'de', 'data', 'dia'],
  end: ['fim', 'data final', 'data de fim', 'ultimo dia', 'ate'],
  kind: ['tipo', 'situacao'],
  person: ['pessoa', 'nome', 'quem'],
  note: ['nota', 'observacao', 'observacoes', 'obs', 'descricao', 'motivo'],
}

/** Planilha com cabeçalho: cada coluna diz o que é, e a nota não é confundida com nome. */
function readCells(cell: (name: keyof typeof COLUMNS) => string, today: string): Read {
  const start = cell('start')
  if (!start) return 'Sem data inicial'
  const dates = readLine(cell('end') ? `${start} a ${cell('end')}` : start, today)
  if (typeof dates === 'string') return dates
  const kind = kindOf(fold(cell('kind')))
  if (!kind) return 'Fala de folga e de trabalho na mesma linha'
  return { ...dates, kind, person: cell('person'), note: cell('note').slice(0, SCHEDULE_NOTE_MAX) }
}

/** `me` é o nome de quem importa. Uma linha de texto é uma tabela de uma coluna só. */
export function planSchedule(
  table: readonly string[][],
  today: string,
  me: string,
  existing: readonly Pick<ScheduleEntry, 'kind' | 'startDate' | 'endDate'>[],
): SchedulePlan | string {
  const header = (table[0] ?? []).map((cell) => searchKeyOf(cell))
  const columnOf = (name: keyof typeof COLUMNS) =>
    header.findIndex((cell) => COLUMNS[name].includes(cell))
  const hasHeader = header.length > 1 && columnOf('start') >= 0
  const keyOf = (item: Pick<ScheduleEntry, 'kind' | 'startDate' | 'endDate'>) =>
    `${item.kind} ${item.startDate} ${item.endDate}`
  const known = new Set(existing.map(keyOf))
  const plan: SchedulePlan = { periods: [], unread: [] }

  table.forEach((cells, index) => {
    const source = cells
      .map((cell) => cell.trim())
      .filter(Boolean)
      .join(' · ')
    if (!source || (hasHeader && index === 0)) return
    const read = hasHeader
      ? readCells((name) => cells[columnOf(name)]?.trim() ?? '', today)
      : readLine(source, today)
    const line = index + 1
    if (typeof read === 'string') return void plan.unread.push({ line, source, reason: read })
    const other = read.person !== '' && searchKeyOf(read.person) !== searchKeyOf(me)
    plan.periods.push({ ...read, line, source, other, duplicate: !other && known.has(keyOf(read)) })
    if (!other) known.add(keyOf(read))
  })
  const total = plan.periods.length + plan.unread.length
  if (total === 0) return 'Não há nenhuma linha para ler.'
  if (total > IMPORT_ROWS_MAX) return `Importe até ${IMPORT_ROWS_MAX} linhas por vez.`
  return plan
}
