import { Node as TiptapNode, getSchema, type AnyExtension, type JSONContent } from '@tiptap/core'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import Image from '@tiptap/extension-image'
import { TableCell, TableHeader, TableKit } from '@tiptap/extension-table'
import { MarkdownManager } from '@tiptap/markdown'
import type { Node as DocNode } from '@tiptap/pm/model'
import StarterKit from '@tiptap/starter-kit'
import { isSafeImage, isSafeLink } from './note-safety'

/**
 * Nota em Markdown aberta como documento de blocos (ADR-095). A nota continua gravada em Markdown.
 * Duas garantias contra perda:
 * - bloco que a pessoa não mudou volta exatamente como estava escrito, caractere por caractere;
 * - bloco que o editor não sabe representar (HTML, nota de rodapé…) vira texto Markdown editável.
 */

/** Bloco com o Markdown puro do que o editor visual não representa. */
export const RawMarkdown = TiptapNode.create({
  name: 'rawMarkdown',
  group: 'block',
  content: 'text*',
  marks: '',
  code: true,
  defining: true,
  parseHTML: () => [{ tag: 'pre[data-markdown]', preserveWhitespace: 'full' as const }],
  renderHTML: () => ['pre', { 'data-markdown': '' }, 0],
  renderMarkdown: (node) => (node.content ?? []).map((child) => child.text ?? '').join(''),
})

/** Extensões do documento. `image` permite à tela trocar o desenho da imagem. */
export function noteExtensions(image: AnyExtension = Image): AnyExtension[] {
  return [
    StarterKit.configure({
      underline: false, // não existe em Markdown
      link: {
        openOnClick: false,
        protocols: ['http', 'https', 'mailto'],
        isAllowedUri: isSafeLink,
      },
    }),
    TaskList,
    TaskItem.configure({
      nested: true,
      a11y: { checkboxLabel: (node) => `Concluir: ${node.textContent || 'item vazio'}` },
    }),
    TableKit.configure({ table: { resizable: false }, tableCell: false, tableHeader: false }),
    // Célula em Markdown é uma linha: só texto, sem listas nem títulos.
    TableCell.extend({ content: 'paragraph+' }),
    TableHeader.extend({ content: 'paragraph+' }),
    // Vale para o que é colado ou arrastado: a imagem da nota gravada não passa por HTML.
    image
      .extend({
        parseHTML: () => [
          {
            tag: 'img[src]',
            getAttrs: (element: HTMLElement) =>
              isSafeImage(element.getAttribute('src') ?? '') && null,
          },
        ],
      })
      .configure({ inline: true }),
    RawMarkdown,
  ]
}

interface Token {
  type: string
  raw: string
  href?: string
  tokens?: Token[]
  items?: Token[]
  nestedTokens?: Token[]
  header?: { tokens: Token[] }[]
  rows?: { tokens: Token[] }[][]
}

const KNOWN_TOKENS = new Set(
  'space heading paragraph text strong em del codespan br link image list list_item checkbox taskList taskItem blockquote code table hr escape'.split(
    ' ',
  ),
)

/** Falso quando o trecho tem algo que o editor descartaria ou mudaria de sentido. */
function isKnown(token: Token): boolean {
  // Quebra de linha dentro de célula é a única marca em HTML que o editor lê e escreve.
  if (token.type === 'html' && /^<br\s*\/?>$/i.test(token.raw)) return true
  if (!KNOWN_TOKENS.has(token.type)) return false
  // Link por referência ([texto][1]) depende de outro bloco.
  if (token.type === 'image' && !token.raw.includes('](')) return false
  if (token.type === 'link' && token.raw.startsWith('[') && !token.raw.includes('](')) return false
  const cells = [...(token.header ?? []), ...(token.rows ?? []).flat()]
  return [
    ...(token.tokens ?? []),
    ...(token.items ?? []),
    ...(token.nestedTokens ?? []),
    ...cells.flatMap((cell) => cell.tokens),
  ].every(isKnown)
}

interface SourceBlock {
  text: string
  /** Espaço entre este bloco e o seguinte, como estava. */
  gap: string
}

export class NoteDocument {
  /** Conteúdo inicial do editor. */
  readonly content: JSONContent
  private readonly manager: MarkdownManager
  private readonly schema
  private readonly blocks: SourceBlock[] = []
  private lead = ''
  private readonly origin = new Map<DocNode, number>()
  private readonly rendered = new WeakMap<DocNode, string>()

  constructor(
    private readonly source: string,
    extensions: AnyExtension[],
  ) {
    this.manager = new MarkdownManager({ extensions })
    this.schema = getSchema(extensions)
    const content: JSONContent[] = []
    for (const token of this.manager.instance.lexer(source) as unknown as Token[]) {
      const last = this.blocks.at(-1)
      if (token.type === 'space') {
        if (last) last.gap += token.raw
        else this.lead += token.raw
        continue
      }
      const text = token.raw.replace(/\n+$/, '')
      this.blocks.push({ text, gap: token.raw.slice(text.length) })
      content.push(this.blockOf(token, text))
    }
    this.content = { type: 'doc', content: content.length > 0 ? content : [{ type: 'paragraph' }] }
  }

  /** Liga os blocos do editor ao texto de origem. Chamar uma vez, com o documento recém-aberto. */
  attach(doc: DocNode): void {
    this.blocks.forEach((_, index) => this.origin.set(doc.child(index), index))
  }

  toMarkdown(doc: DocNode): string {
    let output = ''
    let previous: number | null = null
    let started = false
    doc.forEach((node) => {
      const index = this.originOf(node, previous)
      const text = index === null ? this.render(node) : (this.blocks[index]?.text ?? '')
      if (text === '' && index === null) return
      output += started ? this.gapBefore(index, previous) : index === 0 ? this.lead : ''
      output += text
      previous = index
      started = true
    })
    if (!started && this.blocks.length === 0) return this.source
    if (previous !== null && previous === this.blocks.length - 1)
      output += this.blocks[previous]?.gap ?? ''
    // Nada mudou: devolve o original, inclusive com o fim de linha do Windows.
    return output === this.source.replace(/\r\n?/g, '\n') ? this.source : output
  }

  /** Espaço original quando ele ainda separa blocos; senão, uma linha em branco. */
  private gapBefore(index: number | null, previous: number | null): string {
    if (index !== null && index === (previous ?? -2) + 1) return this.blocks[index - 1]?.gap ?? ''
    const gap = this.blocks[index === null ? (previous ?? -1) : index - 1]?.gap ?? ''
    return gap.includes('\n\n') ? gap : '\n\n'
  }

  /** Bloco do editor para um trecho da nota; o que não volta igual fica como Markdown puro. */
  private blockOf(token: Token, text: string): JSONContent {
    if (isKnown(token)) {
      try {
        const node = this.parseOne(text)
        node?.check()
        if (node && this.rereads(this.render(node), node)) return node.toJSON() as JSONContent
      } catch {
        // Conteúdo que o esquema do editor recusa: cai no Markdown puro.
      }
    }
    return { type: 'rawMarkdown', content: [{ type: 'text', text }] }
  }

  /** O bloco que o Markdown representa, ou nulo se não for exatamente um. */
  private parseOne(text: string): DocNode | null {
    const nodes = (this.manager.parse(text).content ?? []).map((json) =>
      this.schema.nodeFromJSON(json),
    )
    const [first] = nodes
    if (!first) return null
    // Imagem sozinha na linha vem solta: no documento ela fica num parágrafo.
    if (nodes.every((node) => node.isInline)) return this.schema.node('paragraph', null, nodes)
    return nodes.length === 1 ? first : null
  }

  /** O Markdown, relido, dá o mesmo bloco? O nó do editor vem de outro esquema, daí o JSON. */
  private rereads(text: string, node: DocNode): boolean {
    return this.parseOne(text)?.eq(this.schema.nodeFromJSON(node.toJSON())) ?? false
  }

  private render(node: DocNode): string {
    const known = this.rendered.get(node)
    if (known !== undefined) return known
    let text = this.manager
      .serialize({ type: 'doc', content: [node.toJSON() as JSONContent] })
      .replace(/^\n+|\n+$/g, '')
    // Código que contém ``` precisa de uma cerca maior, senão o bloco terminaria no meio.
    if (node.type.name === 'codeBlock' && node.textContent.includes('```')) {
      const longest = Math.max(...(node.textContent.match(/`+/g) ?? []).map((run) => run.length))
      const fence = '`'.repeat(longest + 1)
      text = `${fence}${node.attrs.language ?? ''}\n${node.textContent}\n${fence}`
    }
    // [[nota]] não tem sentido especial em Markdown: fica legível, sem barras.
    text = text.replace(/\\\[\\\[([^[\]\n\\]+)\\\]\\\]/g, '[[$1]]')
    // Texto comum que começa como título, lista ou linha ("# a", "1. b", "---").
    if (node.type.name === 'paragraph' && text !== '' && !this.rereads(text, node))
      text = text.replace(/^(\s*)(?:([#+=-])|(\d+)([.)]))/gm, (_all, space, mark, digits, dot) =>
        mark ? `${space}\\${mark}` : `${space}${digits}\\${dot}`,
      )
    this.rendered.set(node, text)
    return text
  }

  /** Posição do bloco na nota original, se ele não mudou. Desfazer recria blocos iguais. */
  private originOf(node: DocNode, previous: number | null): number | null {
    const known = this.origin.get(node)
    if (known !== undefined) return known
    let found: number | null = null
    for (const [original, index] of this.origin) {
      if (!original.eq(node)) continue
      if (index === (previous ?? -1) + 1) return index
      found ??= index
    }
    return found
  }
}
