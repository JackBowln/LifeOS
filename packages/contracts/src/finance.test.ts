import { describe, expect, it } from 'vitest'
import { TransactionDraftSchema, TransactionSchema, transactionSearchKey } from './finance'

const valid = {
  kind: 'despesa',
  amountCents: 25050,
  date: '2026-12-10',
  category: 'Moradia',
  description: 'Aluguel',
}

describe('TransactionDraftSchema', () => {
  it('aceita um lançamento válido e apara espaços', () => {
    const draft = TransactionDraftSchema.parse({ ...valid, category: '  Moradia ' })
    expect(draft.category).toBe('Moradia')
  })

  it('valor é inteiro em centavos: decimal, zero e negativo são recusados', () => {
    expect(TransactionDraftSchema.safeParse({ ...valid, amountCents: 250.5 }).success).toBe(false)
    expect(TransactionDraftSchema.safeParse({ ...valid, amountCents: 0 }).success).toBe(false)
    expect(TransactionDraftSchema.safeParse({ ...valid, amountCents: -100 }).success).toBe(false)
  })

  it('valor acima do limite é recusado', () => {
    expect(
      TransactionDraftSchema.safeParse({ ...valid, amountCents: 100_000_000_001 }).success,
    ).toBe(false)
  })

  it('exige data civil, categoria e descrição', () => {
    expect(TransactionDraftSchema.safeParse({ ...valid, date: '2026-02-31' }).success).toBe(false)
    expect(TransactionDraftSchema.safeParse({ ...valid, category: '   ' }).success).toBe(false)
    expect(TransactionDraftSchema.safeParse({ ...valid, description: '' }).success).toBe(false)
  })

  it('recusa tipo fora de receita e despesa', () => {
    expect(TransactionDraftSchema.safeParse({ ...valid, kind: 'investimento' }).success).toBe(false)
  })
})

describe('TransactionSchema', () => {
  it('chave de busca ignora acentos e caixa', () => {
    expect(transactionSearchKey({ category: 'Moradia', description: 'Ação' })).toBe(
      transactionSearchKey({ category: 'moradia', description: 'acao' }),
    )
  })

  it('lê um registro completo', () => {
    const record = {
      id: 't1',
      ownerId: 'alice',
      state: 'active',
      createdBy: 'alice',
      updatedBy: 'alice',
      createdAt: '2026-12-18T10:00:00.000Z',
      updatedAt: '2026-12-18T10:00:00.000Z',
      version: 0,
      schemaVersion: 1,
      ...valid,
      searchKey: 'moradia aluguel',
      deletedAt: null,
    }
    expect(TransactionSchema.safeParse(record).success).toBe(true)
  })
})
