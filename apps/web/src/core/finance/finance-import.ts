import {
  CivilDateSchema,
  TRANSACTION_DESCRIPTION_MAX,
  TransactionDraftSchema,
  searchKeyOf,
  type Transaction,
  type TransactionDraft,
  type TransactionKind,
} from '@lifeos/contracts'

/**
 * Lê lançamentos de uma tabela (CSV ou XLSX) por regras fixas (ADR-168). Nada é gravado aqui, e o que
 * não se entende com certeza é devolvido com o motivo, nunca adivinhado.
 */

/** Um lote do Firestore: tudo ou nada. */
export const STATEMENT_ROWS_MAX = 500
/** Extratos trazem o nome do banco e o período antes dos títulos das colunas. */
const HEADER_SEARCH_ROWS = 20

export type StatementField = 'date' | 'amount' | 'description' | 'category'
/** Posição de cada coluna na tabela; -1 quando não foi escolhida. */
export type StatementColumns = Record<StatementField, number>

const TITLES: Record<StatementField, RegExp> = {
  date: /^(data|date|dia)\b/,
  amount: /^(valor|montante|quantia|importancia|amount)\b/,
  description: /^(descricao|descritivo|historico|estabelecimento|titulo|description|title)\b/,
  category: /^(categoria|category)\b/,
}

export interface Statement {
  /** Linhas depois dos títulos, com o número de cada uma na tabela (1 é a primeira). */
  rows: { line: number; cells: string[] }[]
  /** Nome de cada coluna para a pessoa escolher. */
  titles: string[]
  columns: StatementColumns
}

function columnsOf(cells: readonly string[]): StatementColumns {
  const keys = cells.map((cell) => searchKeyOf(cell))
  const find = (field: StatementField) => keys.findIndex((key) => TITLES[field].test(key))
  return {
    date: find('date'),
    amount: find('amount'),
    description: find('description'),
    category: find('category'),
  }
}

/** Acha os títulos e sugere as colunas. Devolve um texto quando não há o que importar. */
export function readStatement(table: readonly string[][]): Statement | string {
  let header = table.slice(0, HEADER_SEARCH_ROWS).findIndex((cells) => {
    const columns = columnsOf(cells)
    return columns.date >= 0 && columns.amount >= 0
  })
  // Sem títulos conhecidos, a primeira linha só é dado se tiver uma data.
  if (header < 0 && !table[0]?.some((cell) => parseStatementDate(cell))) header = 0
  const rows = table
    .map((cells, index) => ({ line: index + 1, cells }))
    .slice(header + 1)
    .filter(({ cells }) => cells.some((cell) => cell.trim() !== ''))
  if (rows.length === 0) return 'Não há nenhuma linha para importar.'
  if (rows.length > STATEMENT_ROWS_MAX)
    return `Importe até ${STATEMENT_ROWS_MAX} linhas por vez. Este arquivo tem ${rows.length}.`
  const names = table[header] ?? []
  const width = Math.max(names.length, ...rows.map(({ cells }) => cells.length))
  const titles = Array.from({ length: width }, (_, index) => {
    const name = names[index]?.trim()
    return name || `Coluna ${index + 1} (${rows[0]!.cells[index]?.trim() || 'vazia'})`
  })
  return { rows, titles, columns: columnsOf(names) }
}

/** Dia/mês/ano ou ano-mês-dia, com ou sem hora depois. Nulo quando não é uma data completa. */
export function parseStatementDate(text: string): string | null {
  const match =
    /^(?:(?<y>\d{4})[-/.](?<m>\d{1,2})[-/.](?<d>\d{1,2})|(?<d2>\d{1,2})[-/.](?<m2>\d{1,2})[-/.](?<y2>\d{4}|\d{2}))(?:[T\s].*)?$/.exec(
      text.trim(),
    )
  if (!match?.groups) return null
  const { y, m, d, y2, m2, d2 } = match.groups
  const year = y ?? (y2!.length === 2 ? `20${y2}` : y2!)
  const date = [year, (m ?? m2)!.padStart(2, '0'), (d ?? d2)!.padStart(2, '0')].join('-')
  return CivilDateSchema.safeParse(date).success ? date : null
}

/**
 * Centavos com sinal, com vírgula ou ponto decimal. Devolve o motivo quando o texto não é um valor ou
 * pode ser lido de dois jeitos: "1.234" é mil ou um e pouco.
 */
export function parseStatementAmount(text: string): number | string {
  const invalid = 'Valor não reconhecido'
  const compact = text.replace(/[\s'’]|R\$|US\$|[€$£]|EUR|BRL|USD|GBP/gi, '').replace(/−/g, '-')
  const signed = /^(?<open>\()?(?<before>[-+])?(?<number>[\d.,]+)(?<after>-)?(?<close>\))?$/.exec(
    compact,
  )?.groups
  if (!signed || Boolean(signed.open) !== Boolean(signed.close)) return invalid
  const number = signed.number!
  const negative = Boolean(signed.open || signed.after || signed.before === '-')

  let cents: number
  if (/^\d+\.\d{9,}$/.test(number)) {
    // Ruído de conta em ponto flutuante numa célula do Excel (59.970000000000006).
    cents = Math.round(Number(number) * 100)
  } else {
    if (/^\d{1,3}[.,]\d{3}$/.test(number))
      return `Valor ambíguo: escreva ${number.replace(/[.,]/, '')},00`
    const parts =
      /^(?<whole>\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+)(?:(?<mark>[.,])(?<fraction>\d{1,2}))?$/.exec(
        number,
      )?.groups
    // O mesmo sinal não separa o milhar e os centavos.
    if (!parts || (parts.mark && parts.whole!.includes(parts.mark))) return invalid
    cents =
      Number(parts.whole!.replace(/[.,]/g, '')) * 100 +
      Number((parts.fraction ?? '').padEnd(2, '0'))
  }
  if (!Number.isSafeInteger(cents)) return invalid
  if (cents === 0) return 'Valor zero'
  return negative ? -cents : cents
}

/** Num extrato com saídas negativas, o valor sem sinal é receita; numa lista de gastos, é despesa. */
export function unsignedKindOf(statement: Statement, amountColumn: number): TransactionKind {
  const negative = statement.rows.some(({ cells }) => {
    const cents = parseStatementAmount(cells[amountColumn] ?? '')
    return typeof cents === 'number' && cents < 0
  })
  return negative ? 'receita' : 'despesa'
}

export interface StatementEntry {
  line: number
  draft: TransactionDraft
  /** Por que pode ser repetido; nulo quando não parece. A pessoa decide. */
  duplicate: string | null
}

export interface StatementPlan {
  entries: StatementEntry[]
  errors: { line: number; source: string; reason: string }[]
}

export function planStatement(
  statement: Statement,
  columns: StatementColumns,
  options: { unsigned: TransactionKind; category: string },
  existing: readonly Transaction[],
): StatementPlan {
  const plan: StatementPlan = { entries: [], errors: [] }
  const keyOf = (item: Pick<TransactionDraft, 'kind' | 'amountCents' | 'date'>) =>
    `${item.kind} ${item.amountCents} ${item.date}`
  // O banco escreve outra descrição: contra o que já existe, bastam valor e data iguais.
  const known = new Map(
    existing.filter(({ state }) => state === 'active').map((item) => [keyOf(item), item]),
  )
  const seen = new Map<string, number>()

  for (const { line, cells } of statement.rows) {
    const cell = (field: StatementField) =>
      (cells[columns[field]] ?? '').replace(/\s+/g, ' ').trim()
    const fail = (reason: string) =>
      plan.errors.push({ line, source: cells.filter((text) => text.trim()).join(' · '), reason })
    const date = parseStatementDate(cell('date'))
    if (!date) {
      fail('Data não reconhecida: use dia/mês/ano')
      continue
    }
    const cents = parseStatementAmount(cell('amount'))
    if (typeof cents === 'string') {
      fail(cents)
      continue
    }
    const parsed = TransactionDraftSchema.safeParse({
      kind: cents < 0 ? 'despesa' : options.unsigned,
      amountCents: Math.abs(cents),
      date,
      category: cell('category') || options.category,
      description: cell('description').slice(0, TRANSACTION_DESCRIPTION_MAX),
    })
    if (!parsed.success) {
      fail(parsed.error.issues[0]?.message ?? 'Dados inválidos')
      continue
    }
    const draft = parsed.data
    const same = known.get(keyOf(draft))
    const exact = `${keyOf(draft)} ${searchKeyOf(draft.description)}`
    const earlier = seen.get(exact)
    plan.entries.push({
      line,
      draft,
      duplicate: same
        ? `Mesmo valor e data de "${same.description}", já registrado.`
        : earlier
          ? `Igual à linha ${earlier}.`
          : null,
    })
    if (!earlier) seen.set(exact, line)
  }
  return plan
}
