import {
  ITEMS_MAX_IMPORT,
  checkItemValues,
  searchKeyOf,
  type Collection,
  type CollectionField,
  type Item,
  type ItemValues,
} from '@lifeos/contracts'
import { parseCsv, spreadsheetSafe, writeCsv } from './csv'

/**
 * Importação e exportação de coleções (ADR-042). Formatos: CSV, JSON e Markdown (tabela).
 * Exportação leva só os itens ativos. Importação mostra o plano linha a linha antes de gravar,
 * e a gravação é tudo ou nada: se alguma linha tem erro, nada entra.
 */

export const IO_FORMATS = ['csv', 'json', 'md', 'xlsx'] as const
export type IoFormat = (typeof IO_FORMATS)[number]

export const IO_FORMAT_LABEL: Record<IoFormat, string> = {
  csv: 'CSV',
  json: 'JSON',
  md: 'Markdown (tabela)',
  xlsx: 'XLSX',
}

export const DUPLICATE_POLICIES = ['criar', 'ignorar'] as const
export type DuplicatePolicy = (typeof DUPLICATE_POLICIES)[number]

export interface ExportFile {
  filename: string
  mime: string
  content: string
}

export const JSON_FORMAT_ID = 'lifeos-colecao'
export const JSON_FORMAT_VERSION = 1

export function fileSlug(name: string): string {
  return (
    searchKeyOf(name)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'colecao'
  )
}

/** Texto de exibição de um valor de campo. Booleanos viram sim/não. */
function displayValue(field: CollectionField, value: ItemValues[string]): string {
  if (value === null || value === undefined) return ''
  if (field.type === 'boolean') return value ? 'sim' : 'não'
  if (Array.isArray(value)) return value.map((file) => file.name).join(', ')
  return String(value)
}

/** Números e booleanos não são texto livre: só o texto passa pela proteção de planilha. */
function cellFor(field: CollectionField, value: ItemValues[string]): string {
  const text = displayValue(field, value)
  return field.type === 'text' || field.type === 'url' || field.type === 'enum'
    ? spreadsheetSafe(text)
    : text
}

/** Cabeçalho e linhas dos itens ativos, já com a proteção de planilha. Base de CSV e XLSX. */
export function exportRows(collection: Collection, items: Item[]): string[][] {
  const fields = collection.fields
  const headers = ['Título', ...fields.map((field) => field.label)]
  const live = items.filter((item) => item.state === 'active')
  return [
    headers,
    ...live.map((item) => [
      spreadsheetSafe(item.title),
      ...fields.map((field) => cellFor(field, item.values[field.key] ?? null)),
    ]),
  ]
}

/** CSV, JSON e Markdown. XLSX fica em `exportXlsx` (carrega a biblioteca de zip sob demanda). */
export function exportItems(
  collection: Collection,
  items: Item[],
  format: Exclude<IoFormat, 'xlsx'>,
  now: string,
): ExportFile {
  const live = items.filter((item) => item.state === 'active')
  const slug = fileSlug(collection.name)
  const fields = collection.fields
  const headers = ['Título', ...fields.map((field) => field.label)]

  if (format === 'json') {
    const document = {
      format: JSON_FORMAT_ID,
      version: JSON_FORMAT_VERSION,
      exportedAt: now,
      collection: {
        name: collection.name,
        description: collection.description,
        fields,
      },
      items: live.map((item) => ({
        title: item.title,
        values: Object.fromEntries(
          fields.map((field) => [field.key, item.values[field.key] ?? null]),
        ),
      })),
    }
    return {
      filename: `${slug}.json`,
      mime: 'application/json;charset=utf-8',
      content: `${JSON.stringify(document, null, 2)}\n`,
    }
  }

  if (format === 'md') {
    const rows = live.map((item) => [
      item.title,
      ...fields.map((field) => displayValue(field, item.values[field.key] ?? null)),
    ])
    const table = [
      `| ${headers.map(escapeMarkdownCell).join(' | ')} |`,
      `| ${headers.map(() => '---').join(' | ')} |`,
      ...rows.map((row) => `| ${row.map(escapeMarkdownCell).join(' | ')} |`),
    ]
    return {
      filename: `${slug}.md`,
      mime: 'text/markdown;charset=utf-8',
      content: `# ${collection.name}\n\n${table.join('\n')}\n`,
    }
  }

  return {
    filename: `${slug}.csv`,
    mime: 'text/csv;charset=utf-8',
    content: writeCsv(exportRows(collection, items)),
  }
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ')
}

// ---------- Importação ----------

export interface ImportRow {
  /** Linha no arquivo (1 é o cabeçalho em CSV e Markdown). */
  line: number
  title: string
  values: ItemValues
  /** Mensagens legíveis, uma por problema. Vazio = linha válida. */
  errors: string[]
  /** Já existe item com o mesmo título, ou repetido no próprio arquivo. */
  duplicate: boolean
}

export interface ImportPlan {
  rows: ImportRow[]
  /** Colunas que não correspondem a nenhum campo: são ignoradas e informadas. */
  unmatched: string[]
  /** Motivo que impede a leitura do arquivo inteiro. Quando existe, rows é vazio. */
  fatal: string | null
}

const TITLE_HEADERS = ['titulo', 'title', 'nome', 'name']

/** Cabeçalho → chave de campo, ou 'title', ou null (sem correspondência). Ignora acento e caixa. */
function resolveColumn(header: string, fields: CollectionField[]): string | 'title' | null {
  const normalized = searchKeyOf(header)
  if (TITLE_HEADERS.includes(normalized)) return 'title'
  const field = fields.find(
    (candidate) =>
      searchKeyOf(candidate.key) === normalized || searchKeyOf(candidate.label) === normalized,
  )
  return field?.key ?? null
}

/** Tabela Markdown: cabeçalho, linha de separação e linhas com barras. `\|` é uma barra literal. */
export function parseMarkdownTable(text: string): string[][] | null {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const start = lines.findIndex(
    (line, index) =>
      line.trim().startsWith('|') &&
      /^\s*\|?[\s|:-]+\|?\s*$/.test(lines[index + 1] ?? '') &&
      (lines[index + 1] ?? '').includes('-'),
  )
  if (start < 0) return null
  const split = (line: string) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split(/(?<!\\)\|/)
      .map((cell) => cell.replace(/\\\|/g, '|').trim())
  const table = [split(lines[start] ?? '')]
  for (let index = start + 2; index < lines.length; index += 1) {
    const line = lines[index] ?? ''
    if (!line.trim().startsWith('|')) break
    table.push(split(line))
  }
  return table
}

interface RawRecord {
  line: number
  title: string
  raw: Record<string, unknown>
}

function planRecords(
  fields: CollectionField[],
  records: RawRecord[],
  existingTitles: string[],
  unmatched: string[],
): ImportPlan {
  if (records.length > ITEMS_MAX_IMPORT)
    return { rows: [], unmatched, fatal: `Importe até ${ITEMS_MAX_IMPORT} itens por vez` }

  // Imagem e Arquivo não vêm de planilha: o anexo nasce do envio do arquivo (ADR-063).
  const importable = fields.filter((field) => field.type !== 'image' && field.type !== 'file')
  const known = new Set(existingTitles.map((title) => searchKeyOf(title)))
  const rows: ImportRow[] = records.map((record) => {
    const errors: string[] = []
    const title = record.title.trim()
    if (title === '') errors.push('Título vazio')
    else if (title.length > 200) errors.push('Título com mais de 200 caracteres')
    const check = checkItemValues(importable, record.raw)
    for (const field of importable) {
      const message = check.errors[field.key]
      if (message) errors.push(`${field.label}: ${message}`)
    }
    const key = searchKeyOf(title)
    const duplicate = title !== '' && known.has(key)
    if (title !== '') known.add(key)
    return { line: record.line, title, values: check.values, errors, duplicate }
  })
  return { rows, unmatched, fatal: null }
}

/** Lê um arquivo e devolve o plano de importação. Nada é gravado aqui. */
export function planImport(
  fields: CollectionField[],
  text: string,
  format: IoFormat,
  existingTitles: string[],
): ImportPlan {
  if (format === 'json') return planJson(fields, text, existingTitles)

  const table = format === 'md' ? parseMarkdownTable(text) : parseCsv(text)
  if (!table) return emptyPlan('Não encontrei uma tabela Markdown com cabeçalho')
  return planTable(fields, table, existingTitles)
}

/** Plano de uma tabela já lida (CSV, Markdown ou XLSX): mesma prévia, mapeamento e validação (ADR-068). */
export function planTable(
  fields: CollectionField[],
  table: string[][],
  existingTitles: string[],
): ImportPlan {
  if (table.length < 2) return emptyPlan('O arquivo não tem linhas de dados')

  const [headers = [], ...body] = table
  const columns = headers.map((header) => resolveColumn(header, fields))
  const titleIndex = columns.indexOf('title')
  if (titleIndex < 0) return emptyPlan('Falta uma coluna "Título"')

  const unmatched = headers.filter((_, index) => columns[index] === null && headers[index] !== '')
  const records: RawRecord[] = body.map((cells, index) => {
    const raw: Record<string, unknown> = {}
    columns.forEach((column, cellIndex) => {
      if (column && column !== 'title') raw[column] = cells[cellIndex] ?? ''
    })
    return { line: index + 2, title: cells[titleIndex] ?? '', raw }
  })
  return planRecords(fields, records, existingTitles, unmatched)
}

function planJson(fields: CollectionField[], text: string, existingTitles: string[]): ImportPlan {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return emptyPlan('O arquivo JSON não pôde ser lido')
  }
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && 'items' in parsed
      ? (parsed as { items: unknown }).items
      : null
  if (!Array.isArray(list)) return emptyPlan('O JSON não tem uma lista "items"')

  const records: RawRecord[] = list.map((entry, index) => {
    const item = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {}
    const values = item.values && typeof item.values === 'object' ? item.values : {}
    return {
      line: index + 1,
      title: typeof item.title === 'string' ? item.title : '',
      raw: values as Record<string, unknown>,
    }
  })
  return planRecords(fields, records, existingTitles, [])
}

function emptyPlan(fatal: string): ImportPlan {
  return { rows: [], unmatched: [], fatal }
}

/** Pode gravar quando o arquivo é legível, tem linhas e nenhuma linha tem erro (tudo ou nada). */
export function canImport(plan: ImportPlan): boolean {
  return (
    plan.fatal === null && plan.rows.length > 0 && plan.rows.every((row) => row.errors.length === 0)
  )
}

/** Linhas que entram de fato, conforme a política de duplicidade. */
export function rowsToWrite(plan: ImportPlan, policy: DuplicatePolicy): ImportRow[] {
  return plan.rows.filter((row) => !(policy === 'ignorar' && row.duplicate))
}
