import { describe, expect, it } from 'vitest'
import { TripDraftSchema, TripItemDraftSchema } from './trips'

const trip = {
  title: ' Porto ',
  destination: '',
  startDate: '2026-12-26',
  endDate: '2026-12-28',
  currency: 'EUR',
  budgetCents: null,
  notes: '',
}
const item = {
  tripId: 't1',
  title: 'Museu',
  date: '2026-12-26',
  time: '10:30',
  place: '',
  costCents: null,
}

describe('contrato de viagens (LIFE-39)', () => {
  it('aceita viagem de um dia e apara o nome', () => {
    expect(TripDraftSchema.parse({ ...trip, endDate: trip.startDate }).title).toBe('Porto')
  })

  it.each([
    [{ endDate: '2026-12-25' }],
    [{ title: '  ' }],
    [{ currency: 'euro' }],
    [{ budgetCents: 0 }],
    [{ budgetCents: 10.5 }],
  ])('recusa viagem com %o', (change) => {
    expect(TripDraftSchema.safeParse({ ...trip, ...change }).success).toBe(false)
  })

  it('horário só vale com dia', () => {
    expect(TripItemDraftSchema.safeParse(item).success).toBe(true)
    expect(TripItemDraftSchema.safeParse({ ...item, date: null, time: null }).success).toBe(true)
    expect(TripItemDraftSchema.safeParse({ ...item, date: null }).success).toBe(false)
    expect(TripItemDraftSchema.safeParse({ ...item, time: '24:00' }).success).toBe(false)
  })
})
