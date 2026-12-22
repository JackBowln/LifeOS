import { getSchema } from '@tiptap/core'
import { DOMSerializer } from '@tiptap/pm/model'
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

/**
 * Página HTML com a nota inteira, sem scripts. `readImage` devolve o conteúdo de uma imagem enviada
 * (`data:`), para o arquivo funcionar sem a conta; nulo quando não foi possível ler.
 */
export async function noteHtml(
  { title, tags, body }: NoteFields,
  readImage: (url: string) => Promise<string | null>,
): Promise<{ html: string; missingImages: number }> {
  const extensions = noteExtensions()
  const schema = getSchema(extensions)
  const content = schema.nodeFromJSON(new NoteDocument(body, extensions).content)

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
  page.body.append(
    DOMSerializer.fromSchema(schema).serializeFragment(content.content, { document: page }),
  )

  for (const link of page.querySelectorAll('a')) {
    link.removeAttribute('target')
    if (!isSafeLink(link.getAttribute('href') ?? '')) link.removeAttribute('href')
  }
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
