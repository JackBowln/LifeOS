import type { TextRange } from '@/core/notes/note-find'

/** Texto de uma página de PDF e onde cada pedaço dele começa e termina (ADR-116). */
export interface PageText {
  text: string
  spans: TextRange[]
}

/** O PDF guarda o texto em pedaços soltos. A quebra de linha vira espaço, para a busca atravessá-la. */
export function pageText(items: { str: string; hasEOL: boolean }[]): PageText {
  let text = ''
  const spans = items.map(({ str, hasEOL }) => {
    const span = { from: text.length, to: text.length + str.length }
    text += str
    if (hasEOL && text !== '' && !/\s$/.test(text)) text += ' '
    return span
  })
  return { text, spans }
}

/** Parte de cada pedaço que cai dentro do trecho, contada a partir do começo do pedaço. */
export function piecesOf(spans: TextRange[], range: TextRange): (TextRange & { index: number })[] {
  return spans.flatMap((span, index) => {
    const from = Math.max(span.from, range.from)
    const to = Math.min(span.to, range.to)
    return from < to ? [{ index, from: from - span.from, to: to - span.from }] : []
  })
}
