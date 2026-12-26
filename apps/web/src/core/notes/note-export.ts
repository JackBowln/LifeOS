import { getSchema } from '@tiptap/core'
import { DOMSerializer, type Node as DocNode } from '@tiptap/pm/model'
import { parseNoteImageUrl } from '@lifeos/contracts'
import type { NoteFields } from './note-draft'
import { NoteDocument, noteExtensions } from './note-document'
import { isSafeImage, isSafeLink } from './note-safety'

/** Exportação da nota aberta (ADR-107). */

/** O texto vai como está na nota; título e etiquetas ficam no cabeçalho, que o Obsidian também lê. */
export function noteMarkdown({ title, tags, body }: NoteFields): string {
  // Texto em JSON é YAML válido: aspas, dois-pontos e quebras não estragam o cabeçalho.
  return `---\ntitle: ${JSON.stringify(title)}\ntags: ${JSON.stringify(tags)}\n---\n\n${body}`
}

/** Nada roda nem é buscado fora do arquivo, a não ser imagens. Vale mesmo se algo passar pela limpeza. */
const POLICY = "default-src 'none'; img-src data: https: http:; style-src 'unsafe-inline'"

const STYLE = `
body { max-width: 46rem; margin: 2rem auto; padding: 0 1rem; color: #14181f; background: #fff;
  font: 1rem/1.6 system-ui, sans-serif; overflow-wrap: anywhere; }
h1, h2, h3, h4, h5, h6 { line-height: 1.25; break-after: avoid; }
.etiquetas { color: #4b5563; }
a { color: #0f6b64; }
img { max-width: 100%; max-height: 90vh; }
blockquote { margin-inline: 0; padding-left: 1rem; border-left: 3px solid #7d8799; }
pre, code { background: #eceff4; font-family: ui-monospace, monospace; font-size: .875em; }
pre { padding: .75rem; white-space: pre-wrap; }
table { border-collapse: collapse; }
th, td { border: 1px solid #7d8799; padding: .375rem .625rem; text-align: left; vertical-align: top; }
th p, td p, li p { margin: 0; }
img, tr, pre { break-inside: avoid; }
ul[data-type=taskList] { list-style: none; padding-left: 0; }
ul[data-type=taskList] li { display: flex; gap: .5rem; }
@media print { body { max-width: none; margin: 0; padding: 0; } }
`

function readDocument(body: string): DocNode {
  const extensions = noteExtensions()
  return getSchema(extensions).nodeFromJSON(new NoteDocument(body, extensions).content)
}

/** O texto da nota em HTML, sem links recusados. As imagens ficam para quem chama. */
function bodyHtml(doc: DocNode, page: Document): DocumentFragment {
  const content = page.createDocumentFragment()
  content.append(
    DOMSerializer.fromSchema(doc.type.schema).serializeFragment(doc.content, { document: page }),
  )
  for (const link of content.querySelectorAll('a')) {
    link.removeAttribute('target')
    if (!isSafeLink(link.getAttribute('href') ?? '')) link.removeAttribute('href')
  }
  return content
}

/**
 * Página HTML com a nota inteira, sem scripts. `readImage` devolve o conteúdo de uma imagem enviada
 * (`data:`), para o arquivo funcionar sem a conta; nulo quando não foi possível ler.
 */
export async function noteHtml(
  { title, tags, body }: NoteFields,
  readImage: (url: string) => Promise<string | null>,
): Promise<{ html: string; missingImages: number }> {
  // Documento à parte: nele nada é carregado nem executado enquanto a página é montada.
  const page = document.implementation.createHTMLDocument(title)
  page.documentElement.lang = 'pt-BR'
  const charset = page.createElement('meta')
  charset.setAttribute('charset', 'utf-8')
  const policy = page.createElement('meta')
  policy.httpEquiv = 'Content-Security-Policy'
  policy.content = POLICY
  const viewport = page.createElement('meta')
  viewport.name = 'viewport'
  viewport.content = 'width=device-width, initial-scale=1'
  const style = page.createElement('style')
  style.textContent = STYLE
  page.head.prepend(charset, policy, viewport)
  page.head.append(style)

  const heading = page.createElement('h1')
  heading.textContent = title
  page.body.append(heading)
  if (tags.length > 0) {
    const line = page.createElement('p')
    line.className = 'etiquetas'
    line.textContent = tags.map((tag) => `#${tag}`).join(' ')
    page.body.append(line)
  }
  page.body.append(bodyHtml(readDocument(body), page))
  for (const box of page.querySelectorAll('input')) box.disabled = true

  let missingImages = 0
  await Promise.all(
    [...page.querySelectorAll('img')].map(async (image) => {
      const source = image.getAttribute('src') ?? ''
      image.referrerPolicy = 'no-referrer'
      if (isSafeImage(source) && !parseNoteImageUrl(source)) return
      const data = parseNoteImageUrl(source) ? await readImage(source) : null
      if (data) return image.setAttribute('src', data)
      missingImages += 1
      image.replaceWith(`[Imagem indisponível${image.alt ? `: ${image.alt}` : ''}]`)
    }),
  )
  return { html: `<!doctype html>\n${page.documentElement.outerHTML}\n`, missingImages }
}

const imageText = (alt: unknown): string => (alt ? `[Imagem: ${String(alt)}]` : '[Imagem]')

/** Texto de um parágrafo ou título. Link vira "texto (endereço)", ou só o endereço se forem iguais. */
function inlineText(block: DocNode): string {
  let output = ''
  let label = ''
  let href = ''
  const closeLink = () => {
    const address = href.replace(/^mailto:/i, '')
    output += !href || label === address || label === href ? label : `${label} (${address})`
    label = ''
  }
  block.forEach((node) => {
    const mark = node.marks.find(({ type }) => type.name === 'link')
    const target = String(mark?.attrs.href ?? '')
    const next = isSafeLink(target) ? target : ''
    // Um link com um trecho em negrito são vários nós seguidos com o mesmo endereço.
    if (next !== href) {
      closeLink()
      href = next
    }
    if (node.type.name === 'hardBreak') label += '\n'
    else if (node.type.name === 'image') {
      const source = String(node.attrs.src ?? '')
      label += imageText(node.attrs.alt)
      if (isSafeImage(source) && !parseNoteImageUrl(source)) label += ` (${source})`
    } else label += node.text ?? ''
  })
  closeLink()
  return output
}

const childrenOf = (node: DocNode): DocNode[] =>
  Array.from({ length: node.childCount }, (_, index) => node.child(index))

function blockText(node: DocNode): string {
  const children = childrenOf(node)
  switch (node.type.name) {
    case 'bulletList':
    case 'orderedList':
    case 'taskList':
      return children
        .map((item, index) => {
          let sign = '•'
          if (node.type.name === 'orderedList') sign = `${Number(node.attrs.start ?? 1) + index}.`
          if (node.type.name === 'taskList') sign = item.attrs.checked ? '☑' : '☐'
          const text = childrenOf(item).map(blockText).join('\n')
          return `${sign} ${text.replace(/\n/g, '\n  ')}`
        })
        .join('\n')
    case 'blockquote':
      return children.map(blockText).join('\n\n')
    case 'table':
      return children
        .map((row) =>
          childrenOf(row)
            .map((cell) => childrenOf(cell).map(blockText).join(' ').replace(/\s+/g, ' '))
            .join('\t'),
        )
        .join('\n')
    case 'horizontalRule':
      return '———'
    case 'codeBlock':
    case 'rawMarkdown':
      return node.textContent
    default:
      return inlineText(node)
  }
}

export interface NoteClipboard {
  html: string
  text: string
  /** Quantas imagens viraram só a descrição. */
  skippedImages: number
}

/**
 * A nota para colar em outro app, com e sem formatação (ADR-137). Não espera nada: o Safari recusa a
 * cópia que não acontece logo depois do toque. Por isso as imagens enviadas viram texto.
 */
export function noteClipboard({ title, body }: Pick<NoteFields, 'title' | 'body'>): NoteClipboard {
  const doc = readDocument(body)
  const page = document.implementation.createHTMLDocument('')
  const name = title.trim()
  if (name) {
    const heading = page.createElement('h1')
    heading.textContent = name
    page.body.append(heading)
  }
  page.body.append(bodyHtml(doc, page))

  // Fora do navegador a caixa de marcar some ao colar: o sinal no texto guarda o que está feito.
  for (const item of page.querySelectorAll('li[data-checked]')) {
    item.querySelector(':scope > label')?.remove()
    const sign = item.getAttribute('data-checked') === 'true' ? '☑ ' : '☐ '
    ;(item.querySelector(':scope > div > p') ?? item).prepend(sign)
  }
  let skippedImages = 0
  for (const image of page.querySelectorAll('img')) {
    const source = image.getAttribute('src') ?? ''
    if (isSafeImage(source) && !parseNoteImageUrl(source)) continue
    skippedImages += 1
    image.replaceWith(imageText(image.alt))
  }
  const text = [name, ...childrenOf(doc).map(blockText)].filter(Boolean).join('\n\n')
  return { html: page.body.innerHTML, text, skippedImages }
}
