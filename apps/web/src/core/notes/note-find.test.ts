// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { getSchema } from '@tiptap/core'
import { findInDocument, findInText, headingsOf } from './note-find'
import { NoteDocument, noteExtensions } from './note-document'

function documentOf(source: string) {
  const extensions = noteExtensions()
  return getSchema(extensions).nodeFromJSON(new NoteDocument(source, extensions).content)
}

describe('busca e índice da nota (ADR-106)', () => {
  it.each([
    ['Pão e pao', 'PAO', ['Pão', 'pao']],
    ['Pa\u0303o quente', 'pão', ['Pa\u0303o']],
    ['aaaa', 'aa', ['aa', 'aa']],
    ['İstambul 😀 fim', 'fim', ['fim']],
    ['a (b) .*', '.*', ['.*']],
    ['a b', '  ', []],
  ])('em %j, %j acha %j', (text, query, expected) => {
    expect(findInText(text, query).map(({ from, to }) => text.slice(from, to))).toEqual(expected)
  })

  it('acha o trecho no documento, também com formatação no meio e depois de imagem', () => {
    const doc = documentOf(
      '# Café\n\n- um ca**fé** ![x](https://a.pt/b.png) cafe\n\n```\ncafé\n```\n\ncaf\n\né',
    )
    const found = findInDocument(doc, 'cafe').map(({ from, to }) => doc.textBetween(from, to))
    expect(found).toEqual(['Café', 'café', 'cafe', 'café'])
  })

  it('índice: títulos com texto, em ordem, inclusive dentro de citação', () => {
    const doc = documentOf('# Um **dois**\n\n#\n\n> ### Dentro\n\n```\n# código\n```\n\nFim\n---')
    expect(headingsOf(doc).map(({ text, level }) => [text, level])).toEqual([
      ['Um dois', 1],
      ['Dentro', 3],
      ['Fim', 2],
    ])
    for (const { position } of headingsOf(doc))
      expect(doc.nodeAt(position)?.type.name).toBe('heading')
  })
})
