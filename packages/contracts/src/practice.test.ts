import { describe, expect, it } from 'vitest'
import { PracticeItemDraftSchema, PracticeSessionDraftSchema, practiceItemSearchKey } from './index'

describe('PracticeItemDraftSchema', () => {
  it('aceita um livro com total de páginas e apara o título', () => {
    const draft = PracticeItemDraftSchema.parse({
      kind: 'leitura',
      title: '  Dom Casmurro ',
      totalPages: 256,
    })
    expect(draft.title).toBe('Dom Casmurro')
    expect(draft.totalPages).toBe(256)
    expect(draft.notes).toBe('')
  })

  it('violão não aceita total de páginas', () => {
    const result = PracticeItemDraftSchema.safeParse({
      kind: 'violao',
      title: 'Escala de Dó',
      totalPages: 10,
    })
    expect(result.success).toBe(false)
  })

  it('violão sem total de páginas é válido, e título vazio não', () => {
    expect(PracticeItemDraftSchema.safeParse({ kind: 'violao', title: 'Bossa' }).success).toBe(true)
    expect(PracticeItemDraftSchema.safeParse({ kind: 'violao', title: '  ' }).success).toBe(false)
  })

  it('a chave de busca junta título e notas sem acento', () => {
    expect(practiceItemSearchKey({ title: 'Ação', notes: 'Clássico' })).toBe('acao classico')
  })
})

describe('PracticeSessionDraftSchema', () => {
  const base = { itemId: 'i1', date: '2026-12-18' }

  it('aceita minutos e páginas opcionais', () => {
    expect(PracticeSessionDraftSchema.parse({ ...base, minutes: 30 }).pages).toBeNull()
    expect(PracticeSessionDraftSchema.parse({ ...base, minutes: 30, pages: 12 }).pages).toBe(12)
  })

  it('recusa zero minutos, minutos quebrados e data fora do formato', () => {
    expect(PracticeSessionDraftSchema.safeParse({ ...base, minutes: 0 }).success).toBe(false)
    expect(PracticeSessionDraftSchema.safeParse({ ...base, minutes: 1.5 }).success).toBe(false)
    expect(
      PracticeSessionDraftSchema.safeParse({ ...base, date: '18/12/2026', minutes: 5 }).success,
    ).toBe(false)
  })
})

describe('música ligada à prática (LIFE-37)', () => {
  it('só violão aponta para uma música', () => {
    const parse = (kind: string) =>
      PracticeItemDraftSchema.safeParse({ kind, title: 'Asa Branca', songId: 'm1' })
    expect(parse('violao').success).toBe(true)
    expect(parse('leitura').error?.issues[0]?.message).toBe('Música só vale para violão')
    expect(PracticeItemDraftSchema.parse({ kind: 'violao', title: 'Escalas' }).songId).toBeNull()
  })
})
