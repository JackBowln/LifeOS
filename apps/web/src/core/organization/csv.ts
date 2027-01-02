/**
 * CSV sem dependências (ADR-042). Lê aspas, quebras de linha dentro de campos e separador
 * vírgula ou ponto e vírgula. Escreve com UTF-8 e BOM, para o Excel abrir os acentos certos.
 */

export type Delimiter = ',' | ';'

/** Escolhe o separador que aparece mais vezes na primeira linha (fora de aspas). */
export function detectDelimiter(text: string): Delimiter {
  const firstLine = text.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] ?? ''
  let commas = 0
  let semicolons = 0
  let quoted = false
  for (const char of firstLine) {
    if (char === '"') quoted = !quoted
    else if (!quoted && char === ',') commas += 1
    else if (!quoted && char === ';') semicolons += 1
  }
  return semicolons > commas ? ';' : ','
}

/** Texto de um arquivo em UTF-8 ou, como muitos bancos exportam, na codificação antiga do Windows. */
export function decodeText(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** Converte o texto em linhas de células. Linhas totalmente vazias são ignoradas. */
export function parseCsv(text: string, delimiter: Delimiter = detectDelimiter(text)): string[][] {
  const source = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false

  const endCell = () => {
    row.push(cell)
    cell = ''
  }
  const endRow = () => {
    endCell()
    if (row.some((value) => value.trim() !== '')) rows.push(row)
    row = []
  }

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index] ?? ''
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        cell += '"'
        index += 1
      } else if (char === '"') quoted = false
      else cell += char
    } else if (char === '"') quoted = true
    else if (char === delimiter) endCell()
    else if (char === '\n') endRow()
    else if (char === '\r') {
      if (source[index + 1] === '\n') index += 1
      endRow()
    } else cell += char
  }
  if (cell !== '' || row.length > 0) endRow()
  return rows
}

/**
 * Protege a planilha contra injeção de fórmulas: células de texto que começam com = + - @ ou
 * tabulação ganham uma aspas simples na frente, para o Excel mostrar o texto e não executar.
 */
export function spreadsheetSafe(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
}

/** Escreve linhas em CSV. Células com separador, aspas ou quebra de linha vão entre aspas. */
export function writeCsv(rows: string[][], delimiter: Delimiter = ','): string {
  const body = rows
    .map((row) => row.map((cell) => quoteCell(cell, delimiter)).join(delimiter))
    .join('\r\n')
  return `\uFEFF${body}\r\n`
}

function quoteCell(value: string, delimiter: Delimiter): string {
  if (value.includes(delimiter) || value.includes('"') || /[\r\n]/.test(value))
    return `"${value.replace(/"/g, '""')}"`
  return value
}
