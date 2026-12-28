import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '@lifeos/contracts'
import { eventsOn, eventTimeText } from './external-events'

const LISBON = 'Europe/Lisbon'
const timed = (id: string, start: string, end: string): CalendarEvent => ({
  id,
  title: id,
  months: [],
  allDay: false,
  start: `${start}:00.000Z`,
  end: `${end}:00.000Z`,
})
const day = (id: string, start: string, end: string): CalendarEvent => ({
  id,
  title: id,
  months: [],
  allDay: true,
  start,
  end,
})
const ids = (events: CalendarEvent[], date: string, zone = LISBON) =>
  eventsOn(events, date, zone).map((event) => event.id)

describe('eventos externos no dia', () => {
  it('dia inteiro não invade o dia seguinte e vem antes dos horários', () => {
    const events = [
      timed('tarde', '2026-12-20T15:00', '2026-12-20T16:00'),
      timed('manha', '2026-12-20T09:00', '2026-12-20T10:00'),
      day('feira', '2026-12-20', '2026-12-21'),
    ]
    expect(ids(events, '2026-12-20')).toEqual(['feira', 'manha', 'tarde'])
    expect(ids(events, '2026-12-21')).toEqual([])
  })

  it('o dia muda com o fuso da pessoa', () => {
    const late = [timed('voo', '2026-12-21T01:00', '2026-12-21T02:00')]
    expect(ids(late, '2026-12-21')).toEqual(['voo'])
    expect(ids(late, '2026-12-20', 'America/Sao_Paulo')).toEqual(['voo'])
    expect(ids(late, '2026-12-21', 'America/Sao_Paulo')).toEqual([])
  })

  it('evento que termina à meia-noite fica só no próprio dia; sem duração também aparece', () => {
    const events = [
      timed('festa', '2026-12-20T22:00', '2026-12-21T00:00'),
      timed('lembrete', '2026-12-20T08:00', '2026-12-20T08:00'),
    ]
    expect(ids(events, '2026-12-20')).toEqual(['lembrete', 'festa'])
    expect(ids(events, '2026-12-21')).toEqual([])
  })

  it('mostra em cada dia só o horário que é dele', () => {
    const trip = timed('viagem', '2026-12-20T18:00', '2026-12-22T09:30')
    expect(eventTimeText(trip, '2026-12-20', LISBON)).toBe('A partir de 18:00')
    expect(eventTimeText(trip, '2026-12-21', LISBON)).toBe('Dia inteiro')
    expect(eventTimeText(trip, '2026-12-22', LISBON)).toBe('Até 09:30')
    const meeting = timed('reuniao', '2026-07-20T09:00', '2026-07-20T10:00')
    expect(eventTimeText(meeting, '2026-07-20', LISBON)).toBe('10:00 às 11:00')
  })
})
