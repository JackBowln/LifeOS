import { describe, expect, it } from 'vitest'
import { CalendarEventSchema } from '@lifeos/contracts'
import { syncWindowAt } from './calendar-event'
import { googleEventsUrl, parseGooglePage } from './google-calendar'

const WINDOW = syncWindowAt(new Date('2026-12-17T10:00:00.000Z'))
const parse = (...items: object[]) => parseGooglePage({ items }, WINDOW)!

describe('eventos do Google Calendar', () => {
  it('traduz horário com fuso e dia inteiro, dentro do contrato', () => {
    const { events } = parse(
      {
        id: 'a_1',
        summary: '  Dentista ',
        start: { dateTime: '2026-12-31T23:30:00-03:00' },
        end: { dateTime: '2027-01-01T00:30:00-03:00' },
      },
      { id: 'b', start: { date: '2027-01-01' }, end: { date: '2027-01-02' } },
    )
    for (const event of events) expect(CalendarEventSchema.safeParse(event).success).toBe(true)
    expect(events[0]).toMatchObject({ title: 'Dentista', start: '2027-01-01T02:30:00.000Z' })
    // A folga de um dia mantém o evento na consulta de dezembro, no fuso de quem está nas Américas.
    expect(events[0]?.months).toEqual(['2026-12', '2027-01'])
    expect(events[1]).toMatchObject({ title: 'Sem título', allDay: true, end: '2027-01-02' })
  })

  it('cancelado, recusado, local de trabalho e fora do período saem da cópia', () => {
    const at = (day: string) => ({ start: { date: day }, end: { date: day } })
    const { events, removed } = parse(
      { id: 'a', status: 'cancelled' },
      { id: 'b', ...at('2026-12-20'), attendees: [{ self: true, responseStatus: 'declined' }] },
      { id: 'c', ...at('2026-12-20'), eventType: 'workingLocation' },
      { id: 'd', ...at('2030-01-01') },
      { id: 'e', ...at('2026-12-20'), attendees: [{ responseStatus: 'declined' }] },
    )
    expect(removed).toEqual(['a', 'b', 'c', 'd'])
    expect(events.map((event) => event.id)).toEqual(['e'])
  })

  it('não pede local, descrição nem lista de convidados', () => {
    const query = new URL(googleEventsUrl({ window: WINDOW })).searchParams
    expect(query.get('fields')).not.toMatch(/location|description|email/)
    expect(query.get('maxAttendees')).toBe('1')
  })

  it('evento muito longo não passa do limite de meses', () => {
    const [event] = parse({
      id: 'a',
      start: { date: '2000-01-01' },
      end: { date: '2090-01-01' },
    }).events
    expect(CalendarEventSchema.safeParse(event).success).toBe(true)
  })
})
