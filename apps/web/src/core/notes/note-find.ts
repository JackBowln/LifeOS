import type { Node as DocNode } from '@tiptap/pm/model'

/** Busca e índice da nota aberta no editor visual (ADR-106). */

export interface TextRange {
  from: number
  to: number
}
export interface NoteHeading {
  text: string
  level: number
  position: number
}

const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Trechos do texto iguais ao pedido, sem diferenciar maiúsculas e acentos e sem se sobrepor. */
export function findInText(text: string, query: string): TextRange[] {
  const wanted = fold(query)
  if (wanted.trim() === '') return []
  let folded = ''
  // Tirar acentos muda o tamanho do texto: cada letra guarda a posição de onde veio.
  const origin: number[] = []
  for (let index = 0; index < text.length; index += 1) {
    const letter = fold(text[index] ?? '')
    folded += letter
    for (let count = 0; count < letter.length; count += 1) origin.push(index)
  }
  const found: TextRange[] = []
  for (let at = folded.indexOf(wanted); at !== -1; at = folded.indexOf(wanted, at + wanted.length))
    found.push({ from: origin[at] ?? 0, to: origin[at + wanted.length] ?? text.length })
  return found
}

/** Resultados no documento. Um trecho com negrito no meio conta; um que atravessa blocos, não. */
export function findInDocument(doc: DocNode, query: string): TextRange[] {
  const found: TextRange[] = []
  doc.descendants((node, position) => {
    if (!node.isTextblock) return
    // Imagem e quebra de linha ocupam uma posição: um sinal no lugar mantém a conta certa.
    const text = node.textBetween(0, node.content.size, '', '\ufffc')
    for (const { from, to } of findInText(text, query))
      found.push({ from: position + 1 + from, to: position + 1 + to })
  })
  return found
}

/** Títulos com texto, na ordem em que aparecem. */
export function headingsOf(doc: DocNode): NoteHeading[] {
  const headings: NoteHeading[] = []
  doc.descendants((node, position) => {
    const text = node.textContent.trim()
    if (node.type.name === 'heading' && text)
      headings.push({ text, level: Number(node.attrs.level), position })
    return !node.isTextblock
  })
  return headings
}
