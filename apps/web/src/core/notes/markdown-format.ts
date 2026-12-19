/**
 * Formatação de notas em Markdown (ADR-080). Funções puras: recebem o texto e a seleção e devolvem a
 * troca a fazer (intervalo substituído, novo texto e nova seleção). A tela aplica a troca, então o
 * desfazer do campo funciona porque a tela usa execCommand. O texto gravado é sempre Markdown.
 */

export interface TextEdit {
  /** Intervalo do texto original que é substituído. */
  from: number
  to: number
  text: string
  /** Seleção depois da troca. */
  selectStart: number
  selectEnd: number
}

export type InlineMark = 'bold' | 'italic' | 'strike' | 'code'
export type BlockKind = 'heading' | 'bullet' | 'numbered' | 'check' | 'quote'

const INLINE_MARKER: Record<InlineMark, string> = {
  bold: '**',
  italic: '*',
  strike: '~~',
  code: '`',
}

/** Prefixo de cada tipo de bloco, sem o número das listas numeradas. */
const BLOCK_PREFIX: Record<Exclude<BlockKind, 'numbered'>, string> = {
  heading: '## ',
  bullet: '- ',
  check: '- [ ] ',
  quote: '> ',
}

/** Qualquer prefixo de bloco no começo da linha, para trocar um tipo por outro. */
const ANY_BLOCK_PREFIX = /^(#{1,6} |[-*] (\[[ xX]\] )?|\d+\. |> )/

/**
 * Negrito, itálico, riscado ou código. Sem seleção, insere o par de marcadores com o cursor no meio.
 * Com o texto já marcado (por dentro ou por fora da seleção), a mesma ação desfaz a marcação.
 */
export function toggleInline(value: string, from: number, to: number, mark: InlineMark): TextEdit {
  const marker = INLINE_MARKER[mark]
  const m = marker.length
  const selected = value.slice(from, to)

  if (selected === '') {
    return { from, to, text: marker + marker, selectStart: from + m, selectEnd: from + m }
  }

  // Marcado por fora: os marcadores estão logo antes e depois, e não fazem parte de um par maior.
  const before = value.slice(from - m, from)
  const after = value.slice(to, to + m)
  const beforeIsolated = value.slice(from - 2 * m, from - m) !== marker
  const afterIsolated = value.slice(to + m, to + 2 * m) !== marker
  if (before === marker && after === marker && beforeIsolated && afterIsolated) {
    return {
      from: from - m,
      to: to + m,
      text: selected,
      selectStart: from - m,
      selectEnd: to - m,
    }
  }

  // Marcado por dentro: a seleção começa e termina com o marcador, sem ser parte de um maior
  // (o itálico em **abc** aplica, não desfaz o negrito).
  const edgesAreWhole = selected[m] !== marker[0] && selected[selected.length - m - 1] !== marker[0]
  if (
    selected.length >= 2 * m &&
    selected.startsWith(marker) &&
    selected.endsWith(marker) &&
    edgesAreWhole
  ) {
    const inner = selected.slice(m, selected.length - m)
    return { from, to, text: inner, selectStart: from, selectEnd: from + inner.length }
  }

  return {
    from,
    to,
    text: marker + selected + marker,
    selectStart: from + m,
    selectEnd: to + m,
  }
}

/** Início e fim das linhas tocadas pela seleção. */
function linesRange(value: string, from: number, to: number): { start: number; end: number } {
  const start = value.lastIndexOf('\n', from - 1) + 1
  const endAt = value.indexOf('\n', to)
  return { start, end: endAt === -1 ? value.length : endAt }
}

/**
 * Título, lista, lista numerada, checklist ou citação nas linhas selecionadas. Se todas já estão
 * nesse tipo, a ação tira o tipo. Trocar de um tipo para outro substitui o prefixo anterior.
 */
export function toggleBlock(value: string, from: number, to: number, kind: BlockKind): TextEdit {
  const { start, end } = linesRange(value, from, to)
  const lines = value.slice(start, end).split('\n')
  const kindPattern =
    kind === 'numbered'
      ? /^\d+\. /
      : kind === 'heading'
        ? /^#{1,6} /
        : kind === 'quote'
          ? /^> /
          : kind === 'check'
            ? /^[-*] \[[ xX]\] /
            : /^[-*] (?!\[[ xX]\] )/
  const nonEmpty = lines.filter((line) => line.trim() !== '')
  const allOfKind = nonEmpty.length > 0 && nonEmpty.every((line) => kindPattern.test(line))

  const stripped = lines.map((line) => line.replace(ANY_BLOCK_PREFIX, ''))
  const rebuilt = allOfKind
    ? stripped
    : stripped.map((line, index) => {
        const prefix = kind === 'numbered' ? `${index + 1}. ` : BLOCK_PREFIX[kind]
        return prefix + line
      })
  const text = rebuilt.join('\n')
  return { from: start, to: end, text, selectStart: start, selectEnd: start + text.length }
}

/**
 * Enter numa linha de lista continua a lista: a próxima linha começa com o mesmo marcador (ou com o
 * número seguinte). Enter numa linha que só tem o marcador sai da lista. Nulo quando não é lista.
 */
export function continueList(value: string, caret: number): TextEdit | null {
  const lineStart = value.lastIndexOf('\n', caret - 1) + 1
  const line = value.slice(lineStart, caret)
  const match = /^(\s*)(?:(\d+)\. |([-*] \[[ xX]\] )|([-*] )|(> ))(.*)$/.exec(line)
  if (!match) return null
  const [, indent = '', number, check, bullet, quote, rest = ''] = match

  if (rest.trim() === '') {
    // Linha vazia do item: tira o marcador e sai da lista.
    return {
      from: lineStart,
      to: caret,
      text: '',
      selectStart: lineStart,
      selectEnd: lineStart,
    }
  }

  let marker: string
  if (number !== undefined) marker = `${indent}${Number(number) + 1}. `
  else if (check !== undefined) marker = `${indent}- [ ] `
  else if (bullet !== undefined) marker = `${indent}${bullet}`
  else marker = `${indent}${quote}`

  const text = `\n${marker}`
  return {
    from: caret,
    to: caret,
    text,
    selectStart: caret + text.length,
    selectEnd: caret + text.length,
  }
}

/** Link: o texto selecionado vira o rótulo e a URL fica marcada para ser trocada. */
export function insertLink(value: string, from: number, to: number): TextEdit {
  const label = value.slice(from, to) || 'texto'
  const text = `[${label}](https://)`
  const urlStart = from + label.length + 3
  return {
    from,
    to,
    text,
    selectStart: urlStart,
    selectEnd: urlStart + 'https://'.length,
  }
}

/** Aplica a troca ao texto, para conferir o resultado (usado nos testes e na tela). */
export function applyEdit(value: string, edit: TextEdit): string {
  return value.slice(0, edit.from) + edit.text + value.slice(edit.to)
}
