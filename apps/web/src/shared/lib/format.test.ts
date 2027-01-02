import { describe, expect, it } from 'vitest'
import { dateText, formatLongDate, formatMoney, greetingFor, hourInTimeZone } from './format'

describe('formatação', () => {
  it('formata data por extenso em PT-BR no fuso informado', () => {
    // 17/12/2026 às 00:30 UTC ainda é 17/12 em Lisboa (UTC+0 no inverno).
    const date = new Date('2026-12-17T00:30:00.000Z')
    expect(formatLongDate(date, 'Europe/Lisbon')).toBe('quinta-feira, 17 de dezembro de 2026')
  })

  it('calcula a hora local respeitando o fuso (não o do computador)', () => {
    const instant = new Date('2026-06-01T12:00:00.000Z')
    expect(hourInTimeZone(instant, 'Europe/Lisbon')).toBe(13)
    expect(hourInTimeZone(instant, 'America/Sao_Paulo')).toBe(9)
  })

  it('escolhe a saudação pela hora', () => {
    expect(greetingFor(4)).toBe('Boa noite')
    expect(greetingFor(9)).toBe('Bom dia')
    expect(greetingFor(15)).toBe('Boa tarde')
    expect(greetingFor(22)).toBe('Boa noite')
  })

  it('mostra a data civil como DD/MM/AAAA, sem passar por fuso', () => {
    expect(dateText('2027-01-02')).toBe('02/01/2027')
    expect(dateText('')).toBe('')
  })

  it('formata centavos como moeda sem ponto flutuante na entrada', () => {
    const text = formatMoney(1250, 'EUR', 'pt-BR')
    expect(text).toContain('12,50')
    expect(text).toContain('€')
  })
})
