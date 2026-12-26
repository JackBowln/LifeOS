// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { Editor } from '@tiptap/core'
import { NoteDocument, noteExtensions } from './note-document'
import { noteClipboard, noteHtml, noteMarkdown } from './note-export'

const fields = (body: string) => ({ title: 'Pão: "café" <b>', tags: ['a', 'b c'], body })
const read = (html: string) => new DOMParser().parseFromString(html, 'text/html')

describe('exportar nota (ADR-107)', () => {
  it('Markdown: texto intacto, com título e etiquetas no cabeçalho', () => {
    expect(noteMarkdown(fields('* a\n\n[[x]]\n'))).toBe(
      '---\ntitle: "Pão: \\"café\\" <b>"\ntags: ["a","b c"]\n---\n\n* a\n\n[[x]]\n',
    )
  })

  it('HTML: guarda a formatação e não leva nada que execute', async () => {
    const body = [
      '# T',
      '<script>alert(1)</script>',
      '<img src=x onerror=alert(1)>',
      '[mau](javascript:alert(1)) [bom](https://a.pt) [rel](/x)',
      '![mau](javascript:alert(1)) ![fora](https://a.pt/i.png)',
      '- [x] feito\n- [ ] fazer',
      '| k |\n| --- |\n| v |',
      '```html\n<script>x</script>\n```',
    ].join('\n\n')
    const { html, missingImages } = await noteHtml(fields(body), async () => null)
    const page = read(html)
    expect(page.querySelectorAll('script, iframe, object, embed, base, form')).toHaveLength(0)
    const attributes = [...page.querySelectorAll('*')].flatMap((el) => [...el.attributes])
    expect(attributes.filter(({ name }) => name.startsWith('on'))).toEqual([])
    expect(attributes.filter(({ value }) => /^\s*javascript:/i.test(value))).toEqual([])
    expect([...page.links].map((link) => link.getAttribute('href'))).toEqual(['https://a.pt'])
    expect([...page.images].map((image) => image.src)).toEqual(['https://a.pt/i.png'])
    expect(page.querySelector('meta[http-equiv]')?.getAttribute('content')).toMatch(
      /^default-src 'none'; img-src/,
    )
    expect(page.title).toBe('Pão: "café" <b>')
    expect(page.querySelector('h1')?.textContent).toBe('Pão: "café" <b>')
    expect(page.querySelector('.etiquetas')?.textContent).toBe('#a #b c')
    expect(page.body.textContent).toContain('<script>alert(1)</script>')
    const boxes = [...page.querySelectorAll('input')].map((box) => [box.checked, box.disabled])
    expect(boxes).toEqual([
      [true, true],
      [false, true],
    ])
    expect(page.querySelector('td')?.textContent).toBe('v')
    expect(missingImages).toBe(1) // a de endereço recusado
  })

  it('imagens enviadas vão dentro do arquivo; a que falha vira aviso no lugar', async () => {
    const reader = vi.fn(async (url: string) =>
      url.includes('ok') ? 'data:image/png;base64,AA' : null,
    )
    const { html, missingImages } = await noteHtml(
      fields('![um](anexo:ok/a.png)\n\n![dois](anexo:falta/b.png)'),
      reader,
    )
    expect(html).toContain('src="data:image/png;base64,AA"')
    expect(html).toContain('[Imagem indisponível: dois]')
    expect(html).not.toContain('anexo:')
    expect(missingImages).toBe(1)
  })
})

describe('copiar nota (ADR-137)', () => {
  const copy = (body: string, title = '') => noteClipboard({ title, body })

  it.each([
    ['## Massa\n\n**Farinha** e *sal* a\\_b', 'Massa\n\nFarinha e sal a_b'],
    ['- a\n  - b\n    - c\n- d', '• a\n  • b\n    • c\n• d'],
    ['3. três\n4. quatro', '3. três\n4. quatro'],
    ['- [x] feito\n- [ ] fazer', '☑ feito\n☐ fazer'],
    ['Ver [o **site**](https://a.pt/x) já', 'Ver o site (https://a.pt/x) já'],
    ['[https://a.pt](https://a.pt)', 'https://a.pt'],
    ['[a@b.pt](mailto:a@b.pt) [fale](mailto:a@b.pt)', 'a@b.pt fale (a@b.pt)'],
    ['[a](https://a.pt)[b](https://b.pt)', 'a (https://a.pt)b (https://b.pt)'],
    ['| k | w |\n| --- | --- |\n| **v** | [l](https://a.pt) |', 'k\tw\nv\tl (https://a.pt)'],
    ['```js\nif (a) *b*\n```', 'if (a) *b*'],
    ['> um\n>\n> dois', 'um\n\ndois'],
    ['[mau](javascript:alert(1))', 'mau'],
    ['![f](https://a.pt/i.png)', '[Imagem: f] (https://a.pt/i.png)'],
    ['<b>puro</b>', '<b>puro</b>'],
  ])('só texto: %s', (body, expected) => {
    expect(copy(body).text).toBe(expected)
  })

  it('leva o título e a formatação, sem links recusados nem caixas de marcar', () => {
    const { html, text } = copy(
      '# T\n\n- [x] feito\n\n[bom](https://a.pt) [mau](javascript:alert(1))',
      ' Pão <b> ',
    )
    const page = read(html)
    expect([...page.querySelectorAll('h1')].map((h) => h.textContent)).toEqual(['Pão <b>', 'T'])
    expect(page.querySelector('li')?.textContent).toBe('☑ feito')
    expect(page.querySelectorAll('input, script')).toHaveLength(0)
    expect([...page.links].map((link) => link.getAttribute('href'))).toEqual(['https://a.pt'])
    expect(text).toBe('Pão <b>\n\nT\n\n☑ feito\n\nbom (https://a.pt) mau')
  })

  it('imagem enviada vira a descrição; a de fora continua', () => {
    const { html, text, skippedImages } = copy('![um](anexo:ok/a.png) ![f](https://a.pt/i.png)')
    expect(skippedImages).toBe(1)
    expect(html).toContain('[Imagem: um]')
    expect(html).not.toContain('anexo:')
    expect(read(html).images).toHaveLength(1)
    expect(text).toBe('[Imagem: um] [Imagem: f] (https://a.pt/i.png)')
  })
})

describe('conteúdo colado (ADR-107)', () => {
  let editor: Editor | null = null
  // O jsdom não tem ClipboardEvent, que o editor cria ao colar.
  beforeAll(() => vi.stubGlobal('ClipboardEvent', class extends Event {}))
  afterEach(() => editor?.destroy())

  function paste(html: string): string {
    const extensions = noteExtensions()
    const note = new NoteDocument('', extensions)
    editor = new Editor({ extensions, content: note.content })
    note.attach(editor.state.doc)
    editor.view.pasteHTML(html)
    return note.toMarkdown(editor.state.doc)
  }

  it.each([
    ['<p>oi<script>alert(1)</script><style>p{}</style> fim</p>', 'oi fim'],
    [
      '<p onclick="x()" style="color:red"><b>a</b></p><iframe src="https://a.pt"></iframe>',
      '**a**',
    ],
    ['<p><a href="javascript:alert(1)">a</a></p>', 'a'],
    ['<p><a href=" java&#10;script:alert(1)">a</a></p>', 'a'],
    [
      '<p><a href="data:text/html,x">a</a> <a href="/rel">b</a> <a href="file:///c">c</a></p>',
      'a b c',
    ],
    [
      '<p><a href="https://a.pt/x">a</a> <a href="mailto:a@b.pt">b</a></p>',
      '[a](https://a.pt/x) [b](mailto:a@b.pt)',
    ],
    [
      '<p>a<img src="javascript:alert(1)"><img src="x" onerror="alert(1)"><img src="data:image/svg+xml,x">b</p>',
      'ab',
    ],
    [
      '<p><img src="https://a.pt/i.png" alt="i" onerror="alert(1)"></p>',
      '![i](https://a.pt/i.png)',
    ],
    ['<p><img src="anexo:abc/i.png" alt="i"></p>', '![i](anexo:abc/i.png)'],
  ])('%s', (html, expected) => {
    expect(paste(html)).toBe(expected)
  })
})
