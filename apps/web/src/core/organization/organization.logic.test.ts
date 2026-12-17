import { describe, expect, it } from 'vitest'
import {
  byUpdatedDesc,
  civilDaysBetween,
  documentStatus,
  matchesSearch,
} from './organization.logic'

describe('datas civis', () => {
  it('conta dias de calendário, inclusive em virada de mês e ano', () => {
    expect(civilDaysBetween('2026-12-17', '2026-12-18')).toBe(1)
    expect(civilDaysBetween('2026-12-31', '2027-01-01')).toBe(1)
    expect(civilDaysBetween('2026-03-01', '2026-02-28')).toBe(-1)
  })
})

describe('situação do documento', () => {
  const today = '2026-12-17'

  it('sem vencimento não tem situação de prazo', () => {
    expect(documentStatus({ expiryDate: null, reminderDays: null }, today)).toEqual({
      kind: 'sem-vencimento',
    })
  })

  it('vencido, vence em breve (dentro do lembrete) e em dia', () => {
    expect(documentStatus({ expiryDate: '2026-12-10', reminderDays: 30 }, today)).toEqual({
      kind: 'vencido',
      days: 7,
    })
    expect(documentStatus({ expiryDate: '2027-01-05', reminderDays: 30 }, today)).toEqual({
      kind: 'vence-em-breve',
      days: 19,
    })
    expect(documentStatus({ expiryDate: '2027-06-01', reminderDays: 30 }, today)).toEqual({
      kind: 'vigente',
      days: 166,
    })
  })

  it('sem lembrete, um vencimento próximo continua "em dia"', () => {
    expect(documentStatus({ expiryDate: '2026-12-20', reminderDays: null }, today).kind).toBe(
      'vigente',
    )
  })
})

describe('busca e ordenação', () => {
  it('casa todas as palavras, sem acento e sem caixa', () => {
    expect(matchesSearch('album otimo caetano 1979', 'ÓTIMO caet')).toBe(true)
    expect(matchesSearch('album otimo', 'otimo rock')).toBe(false)
    expect(matchesSearch('qualquer coisa', '   ')).toBe(true)
  })

  it('ordena pela atualização mais recente', () => {
    const sorted = byUpdatedDesc([
      { id: 'a', updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'b', updatedAt: '2026-02-01T00:00:00.000Z' },
    ])
    expect(sorted.map((item) => item.id)).toEqual(['b', 'a'])
  })
})
