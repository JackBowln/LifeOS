import { describe, expect, it } from 'vitest'
import type { Trip, TripItem } from '@lifeos/contracts'
import { itineraryOf, plannedCents, tripsByTime, whenText } from './travel.logic'

const trip = (id: string, startDate: string, endDate: string, state = 'active') =>
  ({ id, startDate, endDate, state }) as Trip
const item = (id: string, date: string | null, over: Partial<TripItem> = {}) =>
  ({
    id,
    tripId: 't',
    date,
    time: null,
    costCents: null,
    state: 'active',
    createdAt: id,
    ...over,
  }) as TripItem

describe('viagens (LIFE-39)', () => {
  it('separa próximas e passadas; a que termina hoje ainda é próxima', () => {
    const { next, past } = tripsByTime(
      [
        trip('longe', '2027-02-01', '2027-02-03'),
        trip('hoje', '2026-12-20', '2026-12-24'),
        trip('antiga', '2026-01-01', '2026-01-02'),
        trip('recente', '2026-12-20', '2026-12-23'),
        trip('lixeira', '2027-01-01', '2027-01-02', 'deleted'),
      ],
      '2026-12-24',
    )
    expect(next.map(({ id }) => id)).toEqual(['hoje', 'longe'])
    expect(past.map(({ id }) => id)).toEqual(['recente', 'antiga'])
  })

  it.each([
    ['2026-12-20', 'começa em 10 dias'],
    ['2026-12-29', 'começa amanhã'],
    ['2026-12-30', 'dia 1 de 4'],
    ['2027-01-02', 'dia 4 de 4'],
    ['2027-01-03', 'já terminou'],
  ])('em %s: %s', (today, text) => {
    expect(whenText(trip('t', '2026-12-30', '2027-01-02'), today)).toBe(text)
  })

  it('roteiro por dia e horário, com sem dia por último e aviso de fora das datas', () => {
    const days = itineraryOf(trip('t', '2026-12-30', '2027-01-02'), [
      item('a', null),
      item('b', '2027-01-01', { time: '18:00' }),
      item('c', '2027-01-01', { time: '09:00' }),
      item('d', '2027-01-01'),
      item('e', '2027-01-05'),
      item('f', '2026-12-30', { state: 'deleted' }),
      item('g', '2026-12-30', { tripId: 'outra' }),
    ])
    expect(days.map(({ label, items }) => [label, items.map(({ id }) => id).join('')])).toEqual([
      ['Dia 3: sexta-feira, 01/01', 'dcb'],
      ['Terça-feira, 05/01, fora das datas da viagem', 'e'],
      ['Sem dia definido', 'a'],
    ])
  })

  it('soma só os custos ativos da viagem', () => {
    const items = [
      item('a', null, { costCents: 1050 }),
      item('b', null, { costCents: 200 }),
      item('c', null),
      item('d', null, { costCents: 999, state: 'deleted' }),
      item('e', null, { costCents: 999, tripId: 'outra' }),
    ]
    expect(plannedCents('t', items)).toBe(1250)
  })
})
