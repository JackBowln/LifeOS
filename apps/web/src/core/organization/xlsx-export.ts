import type { Collection, Item } from '@lifeos/contracts'
import { exportRows, fileSlug } from './collection-io'

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const SHEET_NAME = 'Itens'
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const SPREADSHEET_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PACKAGE_NS = 'http://schemas.openxmlformats.org/package/2006/relationships'

/** Remove caracteres que o XML 1.0 não aceita (ex.: vindos de colar um arquivo). Tab, LF e CR passam. */
function stripInvalidXml(text: string): string {
  let kept = ''
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0
    const control = code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d
    if (!control && code !== 0xfffe && code !== 0xffff) kept += char
  }
  return kept
}

function escapeXml(text: string): string {
  return stripInvalidXml(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** A, B, …, Z, AA: letra da coluna a partir do índice (0 = A). */
function columnName(index: number): string {
  let n = index + 1
  let name = ''
  while (n > 0) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name
    n = Math.floor((n - 1) / 26)
  }
  return name
}

/**
 * Texto em célula inline: sem fórmulas e sem tipo numérico, como no CSV. Célula vazia não é
 * gravada, e o leitor devolve vazio.
 */
function sheetXml(rows: string[][]): string {
  const body = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, column) =>
          value === ''
            ? ''
            : `<c r="${columnName(column)}${rowIndex + 1}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`,
        )
        .join('')
      return `<row r="${rowIndex + 1}">${cells}</row>`
    })
    .join('')
  return `${XML_HEAD}<worksheet xmlns="${SPREADSHEET_NS}"><sheetData>${body}</sheetData></worksheet>`
}

/** Pacote mínimo: uma planilha, sem estilos. Abre no Excel e no leitor do projeto. */
export function xlsxParts(rows: string[][]): Record<string, string> {
  return {
    '[Content_Types].xml': `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    '_rels/.rels': `${XML_HEAD}<Relationships xmlns="${PACKAGE_NS}"><Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML_HEAD}<workbook xmlns="${SPREADSHEET_NS}" xmlns:r="${REL_NS}"><sheets><sheet name="${SHEET_NAME}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML_HEAD}<Relationships xmlns="${PACKAGE_NS}"><Relationship Id="rId1" Type="${REL_NS}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': sheetXml(rows),
  }
}

export interface XlsxExport {
  filename: string
  mime: string
  content: Blob
}

/** XLSX dos itens ativos. A biblioteca de zip entra só aqui (ADR-072). */
export async function exportXlsx(collection: Collection, items: Item[]): Promise<XlsxExport> {
  const { zipSync, strToU8 } = await import('fflate')
  const parts = xlsxParts(exportRows(collection, items))
  const archive = Object.fromEntries(
    Object.entries(parts).map(([path, xml]) => [path, strToU8(xml)]),
  )
  return {
    filename: `${fileSlug(collection.name)}.xlsx`,
    mime: XLSX_MIME,
    content: new Blob([zipSync(archive)], { type: XLSX_MIME }),
  }
}
