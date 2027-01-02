// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import { searchKeyOf, type Note } from '@lifeos/contracts'
import { backlinksOf, linkedTitles, notesByTitle, relinkBody, renamedLinks } from './note-links'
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

describe('renomear a nota (LIFE-86)', () => {
  it('troca só os links daquele título, e nunca o que está em código', () => {
    const body =
      '[[Casa]] e [[ casa ]], [[Casa nova]], Casa\n\n`[[Casa]]`\n\n```\n[[Casa]]\n```\n\n~~~\n[[Casa]]\n~~~\n[[CASA]]'
    expect(relinkBody(body, 'casa', 'Lar')).toBe(
      '[[Lar]] e [[Lar]], [[Casa nova]], Casa\n\n`[[Casa]]`\n\n```\n[[Casa]]\n```\n\n~~~\n[[Casa]]\n~~~\n[[Lar]]',
    )
  })

  it.each(['Pão & café', 'a_b_ *c*', '<b> x', '~~z~~', 'a `b` c', '100% \\ ok', '$& $1'])(
    'título com sinais, na ida e na volta, também no editor visual: %s',
    (title) => {
      const body = relinkBody('ver [[Casa]] hoje', 'Casa', title)
      expect(linkedTitles(body)).toEqual([title])
      const extensions = noteExtensions()
      const document = new NoteDocument(body, extensions)
      const editor = new Editor({ extensions, content: document.content })
      expect(editor.getText()).toBe(`ver [[${title}]] hoje`)
      document.attach(editor.state.doc)
      editor.commands.insertContentAt(1, 'já ')
      const written = document.toMarkdown(editor.state.doc)
      expect(linkedTitles(relinkBody(written, title, 'Casa'))).toEqual(['Casa'])
      editor.destroy()
    },
  )

  it('acha quem apontava para a nota, com ela mesma, e avisa quando o título novo não serve', () => {
    const notes = [
      note('1', 'Casa', '[[casa]]'),
      note('2', 'Obra', 'ver [[Casa]]'),
      note('3', 'Solta', 'casa'),
      note('4', 'Apagada', '[[Casa]]', { state: 'deleted' }),
    ]
    const found = (id: string, from: string, to: string) => {
      const result = renamedLinks(notes, id, from, to)
      return [result.notes.map((entry) => entry.id).join(), result.blocked]
    }
    expect(found('1', 'Casa', 'Lar')).toEqual(['1,2', false])
    expect(found('1', 'Casa', 'CASÁ')).toEqual(['', false])
    expect(found('1', 'Casa', '')).toEqual(['1,2', true])
    expect(found('1', 'Casa', 'a [b]')).toEqual(['1,2', true])
    // Com título repetido, o link abre a mais antiga.
    expect(found('3', 'Casa', 'Lar')).toEqual(['', false])
    expect(found('3', 'Solta', 'Obra')[1]).toBe(true)
  })
})
