/**
 * Lê a primeira planilha de um .xlsx como tabela de texto (ADR-068). A biblioteca é carregada só
 * quando alguém importa. Ela lê valores salvos: não recalcula fórmulas e ignora macros.
 */
export const XLSX_BYTES_MAX = 2 * 1024 * 1024

export function xlsxTooLarge(file: Pick<File, 'size'>): boolean {
  return file.size > XLSX_BYTES_MAX
}

export async function readXlsxTable(file: File): Promise<string[][]> {
  const { readSheet } = await import('read-excel-file/browser')
  const rows = await readSheet(file, 1)
  return rows.map((row) => row.map(cellText)).filter((row) => row.some((cell) => cell !== ''))
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return String(value)
}
