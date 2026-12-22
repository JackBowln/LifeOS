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
