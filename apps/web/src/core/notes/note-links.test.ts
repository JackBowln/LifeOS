// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import { searchKeyOf, type Note } from '@lifeos/contracts'
import { backlinksOf, linkedTitles, notesByTitle } from './note-links'
import { NoteDocument, noteExtensions } from './note-document'

const note = (id: string, title: string, body = '', over: Partial<Note> = {}): Note =>
  ({ id, title, body, state: 'active', createdAt: `2026-12-0${id}T00:00:00.000Z`, ...over }) as Note

describe('links entre notas (ADR-105)', () => {
  it('lê os títulos citados, sem repetir e sem os que estão em código', () => {
    const body =
      '[[Viagem]] e [[ viagem ]], [[Pão]]\n\n`[[a]]` ``[[b]] ` ``\n\n```\n[[c]]\n```\n\n~~~js\n[[d]]\n~~~\n[[Fim]] [[]] [[x\ny]]'
    expect(linkedTitles(body)).toEqual(['Viagem', 'Pão', 'Fim'])
  })

  it.each([
    'Pão & café',
    'a_b *c*',
    '<b> x',
    'C# ~~z~~',
    'a `b` c',
    '100% \\ ok',
    'www.exemplo.pt | y',
  ])('título com sinais escrito no editor visual: %s', (title) => {
    const extensions = noteExtensions()
    const document = new NoteDocument('a', extensions)
    const editor = new Editor({ extensions, content: document.content })
    document.attach(editor.state.doc)
    editor.commands.insertContentAt(2, { type: 'text', text: ` [[${title}]]` })
    expect(linkedTitles(document.toMarkdown(editor.state.doc))).toEqual([title])
    editor.destroy()
  })

  it('acha a nota sem diferenciar acento; com título repetido, a mais antiga; nunca a da lixeira', () => {
    const notes = [note('3', 'Pao'), note('2', 'Pão'), note('1', 'pão', '', { state: 'deleted' })]
    expect(notesByTitle(notes).get(searchKeyOf('PÃO'))?.id).toBe('2')
  })

  it('backlinks: só notas ativas que apontam para esta, sem ela mesma', () => {
    const notes = [
      note('1', 'Casa', '[[casa]]'),
      note('2', 'Obra', 'ver [[Casa]]'),
      note('3', 'Solta', 'casa'),
      note('4', 'Apagada', '[[Casa]]', { state: 'deleted' }),
    ]
    expect(backlinksOf('1', notes).map(({ id }) => id)).toEqual(['2'])
  })
})
