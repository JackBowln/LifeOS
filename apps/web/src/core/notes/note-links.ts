import { searchKeyOf, type Note } from '@lifeos/contracts'

/** Link entre notas: `[[título da nota]]` (ADR-105). */
export const NOTE_LINK = /\[\[([^[\]\n]+)\]\]/g

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>' }

/** Títulos citados no Markdown da nota, sem repetir. Dentro de código, `[[x]]` é só texto. */
export function linkedTitles(body: string): string[] {
  const text = body
    .replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[`~]*[ \t]*$|$(?![\s\S]))/gm, '')
    .replace(/(?<![\\`])(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g, '')
    // O editor visual grava "a_b" como "a\_b" e "&" como "&amp;".
    .replace(/\\([!-/:-@[-`{-~])/g, '$1')
    .replace(/&(?:amp|lt|gt);/g, (entity) => ENTITIES[entity] ?? entity)
  const byKey = new Map<string, string>()
  for (const [, inner = ''] of text.matchAll(NOTE_LINK)) {
    const title = inner.trim()
    const key = searchKeyOf(title)
    if (key && !byKey.has(key)) byKey.set(key, title)
  }
  return [...byKey.values()]
}

/** Colchete no título fecharia o link antes da hora. */
export const canLinkTo = (title: string): boolean => !/[[\]]/.test(title)

/**
 * Nota que cada título abre, sem diferenciar maiúsculas e acentos. Com títulos repetidos, vale a mais
 * antiga: a resposta não muda quando alguém edita uma delas.
 */
export function notesByTitle(notes: Note[]): Map<string, Note> {
  const found = new Map<string, Note>()
  for (const note of notes) {
    if (note.state !== 'active') continue
    const key = searchKeyOf(note.title)
    if (!key) continue
    const known = found.get(key)
    if (
      !known ||
      note.createdAt < known.createdAt ||
      (note.createdAt === known.createdAt && note.id < known.id)
    )
      found.set(key, note)
  }
  return found
}

/** Notas ativas que têm um link para a nota informada. */
export function backlinksOf(noteId: string, notes: Note[]): Note[] {
  const targets = notesByTitle(notes)
  return notes.filter(
    (note) =>
      note.state === 'active' &&
      note.id !== noteId &&
      note.body.includes('[') &&
      linkedTitles(note.body).some((title) => targets.get(searchKeyOf(title))?.id === noteId),
  )
}

/** Título como texto comum do Markdown, para o editor visual não ler "a_b_" como itálico. */
const asText = (title: string): string =>
  title
    .replace(/[\\`*_~]/g, '\\$&')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

/** Bloco de código, código na linha (ficam como estão) ou link, com ou sem as barras do editor. */
const CODE_OR_LINK =
  /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[`~]*[ \t]*$|$(?![\s\S]))|(?<![\\`])(`+)(?!`)[\s\S]*?(?<!`)\2(?!`)|\\?\[\\?\[((?:\\[^[\]\n]|[^[\]\n\\])+)\\?\]\\?\]/gm

/** O texto da nota com os links de um título trocados pelo título novo. */
export function relinkBody(body: string, from: string, to: string): string {
  const key = searchKeyOf(from)
  return body.replace(CODE_OR_LINK, (whole, _fence, _ticks, inner?: string) => {
    const [title] = inner === undefined ? [] : linkedTitles(`[[${inner}]]`)
    return title !== undefined && searchKeyOf(title) === key ? `[[${asText(to)}]]` : whole
  })
}

/**
 * Notas que apontavam para a nota `id` pelo título antigo. `blocked`: um link com o título novo não
 * chegaria a ela (vazio, com colchetes ou igual ao de uma nota mais antiga).
 */
export function renamedLinks(
  notes: Note[],
  id: string,
  from: string,
  to: string,
): { notes: Note[]; blocked: boolean } {
  const opens = (title: string) =>
    notesByTitle(notes.map((note) => (note.id === id ? { ...note, title } : note))).get(
      searchKeyOf(title),
    )?.id === id
  if (searchKeyOf(from) === searchKeyOf(to) || !opens(from)) return { notes: [], blocked: false }
  return {
    notes: notes.filter(
      (note) => note.state === 'active' && relinkBody(note.body, from, to) !== note.body,
    ),
    blocked: !canLinkTo(to) || !opens(to),
  }
}
