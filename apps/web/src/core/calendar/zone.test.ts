import { describe, expect, it } from 'vitest'
import { civilDateOf, minutesOfDayIn, zonedToUtc } from './zone'

describe('fuso horário', () => {
  it('converte horário de Lisboa no inverno (UTC+0) e no verão (UTC+1)', () => {
    expect(zonedToUtc('2026-12-17', 9 * 60, 'Europe/Lisbon').toISOString()).toBe(
      '2026-12-17T09:00:00.000Z',
    )
    expect(zonedToUtc('2026-07-01', 9 * 60, 'Europe/Lisbon').toISOString()).toBe(
      '2026-07-01T08:00:00.000Z',
    )
  })

  it('o inverso devolve o horário de parede e a data do fuso', () => {
    const instant = new Date('2026-07-01T08:30:00.000Z')
    expect(minutesOfDayIn(instant, 'Europe/Lisbon')).toBe(9 * 60 + 30)
    expect(civilDateOf(new Date('2026-07-01T23:30:00.000Z'), 'Europe/Lisbon')).toBe('2026-07-02')
    expect(civilDateOf(new Date('2026-07-01T23:30:00.000Z'), 'America/Sao_Paulo')).toBe(
      '2026-07-01',
    )
    expect(civilDateOf(new Date('2026-07-02T02:30:00.000Z'), 'America/Sao_Paulo')).toBe(
      '2026-07-01',
    )
  })
})
