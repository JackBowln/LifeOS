import type { ExportedPart } from '@lifeos/contracts'

/** Exportação da conta (LIFE-69, ADR-166): um zip com os dados, os anexos e a lista do conteúdo. */

export interface ExportSection {
  /** "Conta" ou o nome do espaço. */
  name: string
  /** Pasta dentro do arquivo: única mesmo com dois espaços de mesmo nome. */
  folder: string
  part: ExportedPart
}

export interface ExportSummary {
  name: string
  records: number
  files: number
}

const NOT_INCLUDED = [
  'Senhas e permissões das contas conectadas (Google, Spotify e outras).',
  'Tokens dos assistentes de IA.',
  'Acordos da Casa de que você não participa.',
  'O registro de segurança do servidor.',
]

const count = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`

export const summaryText = ({ name, records, files }: ExportSummary): string =>
  `${name}: ${count(records, 'registro', 'registros')}${files ? ` e ${count(files, 'anexo', 'anexos')}` : ''}`

/** Registros por coleção: `workspaces/x/notes/n/history/1` conta em "notes/history". */
function byCollection(part: ExportedPart): [string, number][] {
  const totals = new Map<string, number>()
  for (const { path } of part.documents) {
    const names = path.split('/').filter((_, index) => index % 2 === 0)
    const name = (names.length > 1 ? names.slice(1) : names).join('/')
    totals.set(name, (totals.get(name) ?? 0) + 1)
  }
  return [...totals].sort(([a], [b]) => a.localeCompare(b))
}

/** A lista do que foi incluído, do que ficou de fora e do que falhou. */
export function contentsText(sections: ExportSection[], missing: string[], at: string): string {
  return [
    `Dados do LifeOS exportados em ${at}.`,
    '',
    'INCLUÍDO',
    ...sections.flatMap(({ name, folder, part }) => [
      '',
      summaryText({ name, records: part.documents.length, files: part.files.length }),
      `  Arquivo: ${folder}/dados.json`,
      ...byCollection(part).map(([collection, total]) => `  ${collection}: ${total}`),
    ]),
    '',
    'NÃO INCLUÍDO',
    ...NOT_INCLUDED.map((item) => `  ${item}`),
    ...(missing.length
      ? ['', 'NÃO FOI POSSÍVEL BAIXAR', ...missing.map((path) => `  ${path}`)]
      : []),
    '',
  ].join('\r\n')
}

/**
 * Monta o zip. Um anexo por vez, e cada um vira Blob ao terminar, que o navegador pode tirar da
 * memória: um espaço chega a 1 GB. Anexo que falha entra na lista, em vez de derrubar o resto.
 */
export async function buildExport(
  sections: ExportSection[],
  readFile: (path: string) => Promise<Uint8Array>,
  at: string,
): Promise<{ content: Blob; missing: string[] }> {
  const { Zip, ZipDeflate, ZipPassThrough, strToU8 } = await import('fflate')
  const blobs: Blob[] = []
  let chunks: Uint8Array<ArrayBuffer>[] = []
  const zip = new Zip((error, chunk) => {
    if (error) throw error
    chunks.push(chunk as Uint8Array<ArrayBuffer>)
  })
  const flush = () => {
    blobs.push(new Blob(chunks))
    chunks = []
  }
  const addText = (name: string, text: string) => {
    const entry = new ZipDeflate(name)
    zip.add(entry)
    entry.push(strToU8(text), true)
    flush()
  }

  const missing: string[] = []
  for (const { folder, part } of sections) {
    addText(`${folder}/dados.json`, JSON.stringify(part.documents, null, 2))
    for (const path of part.files) {
      let bytes: Uint8Array
      try {
        bytes = await readFile(path)
      } catch {
        missing.push(path)
        continue
      }
      // Foto e PDF já são comprimidos.
      const entry = new ZipPassThrough(`${folder}/${path.split('/').slice(2).join('/')}`)
      zip.add(entry)
      entry.push(bytes, true)
      flush()
    }
  }
  addText('CONTEUDO.txt', contentsText(sections, missing, at))
  zip.end()
  flush()
  return { content: new Blob(blobs, { type: 'application/zip' }), missing }
}
