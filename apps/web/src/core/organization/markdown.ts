/**
 * Markdown seguro (ADR-041). Converte o texto em blocos e trechos de dados, nunca em HTML:
 * a tela desenha cada trecho como texto. Assim não há `v-html`, e nada escrito pelo usuário
 * (nem outra pessoa do espaço) vira marcação ativa. Suporta o básico: títulos, listas,
 * parágrafos, código (cerca e em linha), negrito, itálico e links http(s).
 */

export interface Run {
  text: string
  bold?: boolean
  italic?: boolean
  code?: boolean
  /** Só http ou https. Outros esquemas viram texto comum. */
  href?: string
}

export type Block =
  | { kind: 'heading'; level: 1 | 2 | 3; runs: Run[] }
  | { kind: 'paragraph'; runs: Run[] }
  | { kind: 'list'; items: Run[][] }
  | { kind: 'code'; text: string }

const HEADING = /^(#{1,3})\s+(.*)$/
const BULLET = /^\s*[-*]\s+(.*)$/
const FENCE = /^```/

/** Quebra o texto em blocos. Linhas em branco separam parágrafos; cerca ``` vira código literal. */
export function markdownBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let paragraph: string[] = []
  let list: string[] | null = null

  const flush = () => {
    if (paragraph.length > 0)
      blocks.push({ kind: 'paragraph', runs: inlineRuns(paragraph.join(' ')) })
    paragraph = []
  }
  const flushList = () => {
    if (list) blocks.push({ kind: 'list', items: list.map(inlineRuns) })
    list = null
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? ''

    if (FENCE.test(line.trim())) {
      flush()
      flushList()
      const code: string[] = []
      index += 1
      while (index < lines.length && !FENCE.test((lines[index] ?? '').trim())) {
        code.push(lines[index] ?? '')
        index += 1
      }
      blocks.push({ kind: 'code', text: code.join('\n') })
      continue
    }

    const heading = HEADING.exec(line)
    if (heading) {
      flush()
      flushList()
      const level = (heading[1] ?? '#').length as 1 | 2 | 3
      blocks.push({ kind: 'heading', level, runs: inlineRuns(heading[2] ?? '') })
      continue
    }

    const bullet = BULLET.exec(line)
    if (bullet) {
      flush()
      list = list ?? []
      list.push(bullet[1] ?? '')
      continue
    }

    if (line.trim() === '') {
      flush()
      flushList()
      continue
    }

    flushList()
    paragraph.push(line.trim())
  }
  flush()
  flushList()
  return blocks
}

/** Trechos de texto com ênfase. Padrões: `código`, **negrito**, *itálico* e [texto](https://...). */
const INLINE = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|\[([^\]\n]+)\]\(([^)\s]+)\)/g

export function inlineRuns(text: string): Run[] {
  const runs: Run[] = []
  let cursor = 0
  for (const match of text.matchAll(INLINE)) {
    const start = match.index ?? 0
    if (start > cursor) runs.push({ text: text.slice(cursor, start) })
    const [whole, code, bold, italic, label, url] = match
    if (code !== undefined) runs.push({ text: code, code: true })
    else if (bold !== undefined) runs.push({ text: bold, bold: true })
    else if (italic !== undefined) runs.push({ text: italic, italic: true })
    else if (label !== undefined && url !== undefined && isSafeUrl(url))
      runs.push({ text: label, href: url })
    else runs.push({ text: whole })
    cursor = start + whole.length
  }
  if (cursor < text.length) runs.push({ text: text.slice(cursor) })
  return runs
}

export function isSafeUrl(value: string): boolean {
  return /^https?:\/\/[^\s]+$/i.test(value)
}
