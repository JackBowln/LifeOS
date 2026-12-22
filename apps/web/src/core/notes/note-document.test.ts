// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import { NoteDocument, noteExtensions } from './note-document'

let editor: Editor | null = null
function open(source: string) {
  const extensions = noteExtensions()
  const note = new NoteDocument(source, extensions)
  editor = new Editor({ extensions, content: note.content })
  note.attach(editor.state.doc)
  return {
    editor,
    kinds: () => {
      const names: string[] = []
      editor?.state.doc.forEach((node) => names.push(node.type.name))
      return names
    },
    markdown: () => note.toMarkdown(editor!.state.doc),
  }
}
afterEach(() => {
  editor?.destroy()
  editor = null
})

/** Blocos no estilo de quem escreve à mão, inclusive o que o editor regravaria de outro jeito. */
const BLOCKS = [
  '# Título',
  'Título\n======',
  '###### nível seis',
  'linha um\nlinha dois  \nquebra dura',
  '* asterisco\n* outro',
  '+ mais\n+ outro',
  '- a\n  - b\n    - c\n- d',
  '- solta\n\n- lista',
  '3) três\n4) quatro',
  '- [ ] fazer\n- [x] feito\n  - [ ] dentro',
  '- [ ] tarefa\n- item comum',
  '> citação\n> > dentro\n> - lista',
  '```js\nconst a = 1\n\n\nb\n```',
  '~~~\ntil\n~~~',
  '    código recuado',
  '| a | b |\n|---|:-:|\n| 1 | **2** |\n| `a\\|b` | |',
  '![alt](https://exemplo.pt/a.png)',
  '![foto](anexo:abc-1/praia%20azul.jpg) depois',
  '[t](https://exemplo.pt "título") e <https://exemplo.pt/a_b>',
  '***ab*** ~~c~~ `d` __e__ _f_',
  '2 \\* 3 e a_b_c [x] AT&T &amp; #oi',
  '<div class="x">html</div>',
  'texto <b>negrito</b> <!-- nota -->',
  '[^1]: rodapé',
  'ref[^1] e [link][ref]',
  '[ref]: https://exemplo.pt',
  '[[Outra nota]]',
  '[perigo](javascript:alert(1))',
  '***',
  '$x_1$ \\n',
  '- ',
  '#',
]

describe('nota aberta no editor visual volta igual (ADR-095)', () => {
  it.each(BLOCKS)('abrir não muda: %j', (source) => {
    expect(open(source).markdown()).toBe(source)
  })

  it.each(['', '\n\n', '\n\n# a\n\n\n\nb\n\n', 'a\r\n\r\nb', '\ta', 'fim\n', BLOCKS.join('\n\n')])(
    'espaços e fins de linha: %j',
    (source) => {
      expect(open(source).markdown()).toBe(source)
    },
  )

  it('mudar um bloco não toca em nenhum outro', () => {
    for (let index = 0; index < BLOCKS.length; index += 1) {
      const rest = BLOCKS.filter((_, position) => position !== index)
      const source = ['Editar aqui', ...rest].join('\n\n\n')
      const note = open(source)
      note.editor.commands.insertContentAt(1, 'X')
      expect(note.markdown()).toBe(source.replace('Editar', 'XEditar'))
      note.editor.destroy()
    }
  })

  it('desfazer devolve o texto original', () => {
    const source = '* a\n* b\n\nTítulo\n---\n\nfim'
    const note = open(source)
    note.editor.commands.insertContentAt(3, 'X')
    expect(note.markdown()).toContain('- Xa')
    note.editor.commands.undo()
    expect(note.markdown()).toBe(source)
  })

  it('o que o editor não representa vira Markdown puro, com o texto inteiro', () => {
    const source = '<div>oi</div>\n\n[^1]: rodapé\n\n[a][ref]\n\n[ref]: https://exemplo.pt'
    const note = open(source)
    expect(note.kinds().slice(0, 4)).toEqual(Array(4).fill('rawMarkdown'))
    expect(note.editor.getText()).toContain('<div>oi</div>')
  })

  it('os blocos do dia a dia abrem como blocos, não como Markdown puro', () => {
    const source =
      '# a\n\nb **c**\n\n- d\n\ne\n\n1. f\n\ng\n\n- [ ] h\n\n> i\n\n```\nj\n```\n\n| k |\n| --- |\n| l |\n\n![m](https://n.pt)\n\n[o](https://p.pt)\n\n---\n\nq\nr'
    expect(open(source).kinds()).not.toContain('rawMarkdown')
  })
})

describe('o que se escreve no editor visual é relido igual (ADR-095)', () => {
  it.each([
    '2*3*4 e a_b_',
    '# não é título',
    '- não é lista',
    '1. não é lista',
    '---',
    '<b>texto</b> & mais',
    '| a |',
    '> x',
    '[[Outra nota]]',
    '[ ] caixa',
    '\\* barra',
  ])('texto comum continua texto: %j', (text) => {
    const first = open('')
    first.editor.commands.setContent({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
    })
    const markdown = first.markdown()
    first.editor.destroy()
    const again = open(markdown)
    expect(again.kinds()[0]).toBe('paragraph')
    expect(again.editor.state.doc.firstChild?.textContent).toBe(text)
  })

  it.each([
    [{ type: 'taskList', content: [{ type: 'taskItem', content: [{ type: 'paragraph' }] }] }],
    [{ type: 'codeBlock' }],
    [
      {
        type: 'codeBlock',
        content: [{ type: 'text', text: 'a\n```\nb' }],
      },
    ],
    [
      {
        type: 'table',
        content: ['tableHeader', 'tableCell'].map((type) => ({
          type: 'tableRow',
          content: [
            {
              type,
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', text: 'a|b' },
                    { type: 'hardBreak' },
                    { type: 'text', text: 'c' },
                  ],
                },
              ],
            },
            { type, content: [{ type: 'paragraph' }] },
          ],
        })),
      },
    ],
  ])('bloco novo continua bloco ao reabrir: %j', (block) => {
    const first = open('')
    first.editor.commands.setContent({ type: 'doc', content: [block] })
    const markdown = first.markdown()
    const text = first.editor.state.doc.firstChild?.textContent
    first.editor.destroy()
    const again = open(markdown)
    expect(again.kinds()[0]).toBe(block.type)
    expect(again.editor.state.doc.firstChild?.textContent).toBe(text)
  })

  it('números e sinais no começo da linha não ganham barra à toa', () => {
    const note = open('a')
    note.editor.commands.insertContentAt(1, '-5 graus em 2026. ')
    expect(note.markdown()).toBe('-5 graus em 2026. a')
  })

  it('bloco novo entre linhas coladas não se junta ao vizinho', () => {
    const note = open('# a\nb')
    note.editor.commands.insertContentAt(3, {
      type: 'paragraph',
      content: [{ type: 'text', text: 'novo' }],
    })
    expect(note.markdown()).toBe('# a\n\nnovo\n\nb')
  })

  it('[[nota]] é gravado sem barras', () => {
    const note = open('a')
    note.editor.commands.insertContentAt(2, ' [[Outra nota]]')
    expect(note.markdown()).toBe('a [[Outra nota]]')
  })
})
