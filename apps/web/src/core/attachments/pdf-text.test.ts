import { describe, expect, it } from 'vitest'
import { findInText } from '@/core/notes/note-find'
import { pageText, piecesOf } from './pdf-text'

const page = pageText([
  { str: 'Contrato de', hasEOL: true },
  { str: 'locação ', hasEOL: true },
  { str: '', hasEOL: true },
  { str: 'anual', hasEOL: false },
])

describe('texto da página do PDF (ADR-116)', () => {
  it('junta os pedaços com um espaço só em cada quebra de linha', () => {
    expect(page.text).toBe('Contrato de locação anual')
  })

  it('acha o trecho que atravessa a linha e diz a parte de cada pedaço', () => {
    const [match] = findInText(page.text, 'DE LOCACAO')
    expect(match && page.text.slice(match.from, match.to)).toBe('de locação')
    expect(match && piecesOf(page.spans, match)).toEqual([
      { index: 0, from: 9, to: 11 },
      { index: 1, from: 0, to: 7 },
    ])
  })
})
