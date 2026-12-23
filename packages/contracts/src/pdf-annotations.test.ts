import { describe, expect, it } from 'vitest'
import { PDF_QUOTE_MAX, PdfAnnotationDraftSchema } from './pdf-annotations'

const draft = { attachmentId: 'a1', page: 1, start: 0, end: 0, quote: '', note: '' }
const accepts = (changes: object) =>
  PdfAnnotationDraftSchema.safeParse({ ...draft, ...changes }).success

describe('anotação em PDF (ADR-116)', () => {
  it('aceita só o trecho, só o texto ou os dois; vazia não', () => {
    expect(accepts({ start: 2, end: 6, quote: 'casa' })).toBe(true)
    expect(accepts({ note: 'Rever' })).toBe(true)
    expect(accepts({ start: 2, end: 6, quote: 'casa', note: 'Rever' })).toBe(true)
    expect(accepts({ note: '   ' })).toBe(false)
  })

  it('recusa posição que não combina com o trecho e trecho longo demais', () => {
    expect(accepts({ start: 6, end: 6, quote: 'casa' })).toBe(false)
    expect(accepts({ start: 2, end: 6, note: 'Rever' })).toBe(false)
    expect(accepts({ end: PDF_QUOTE_MAX + 1, quote: 'a'.repeat(PDF_QUOTE_MAX + 1) })).toBe(false)
  })
})
