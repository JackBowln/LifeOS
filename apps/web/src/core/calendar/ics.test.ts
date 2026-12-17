import { describe, expect, it } from 'vitest'
import { buildIcs, foldLine, parseIcs } from './ics'

const NOW = new Date('2026-12-17T10:00:00.000Z')

describe('ICS: exportação', () => {
  it('exporta prazo como evento de dia inteiro com DTEND no dia seguinte', () => {
    const ics = buildIcs(
      [{ uid: 't1@lifeos', summary: 'Pagar aluguel', allDay: true, date: '2026-12-31' }],
      NOW,
    )
    expect(ics).toContain('BEGIN:VEVENT\r\nUID:t1@lifeos\r\n')
    expect(ics).toContain('DTSTART;VALUE=DATE:20261231')
    expect(ics).toContain('DTEND;VALUE=DATE:20270101')
    expect(ics).toContain('SUMMARY:Pagar aluguel')
    expect(ics).toContain('DTSTAMP:20261217T100000Z')
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
  })

  it('escapa vírgula, ponto e vírgula, barra e quebra de linha', () => {
    const ics = buildIcs(
      [{ uid: 'x', summary: 'a, b; c\\d\ne', allDay: true, date: '2026-01-01' }],
      NOW,
    )
    expect(ics).toContain('SUMMARY:a\\, b\\; c\\\\d\\ne')
  })

  it('dobra linhas longas em até 75 bytes, sem quebrar caracteres multibyte', () => {
    const long = 'ção'.repeat(60)
    const folded = foldLine(`SUMMARY:${long}`)
    for (const piece of folded.split('\r\n')) {
      expect(new TextEncoder().encode(piece).length).toBeLessThanOrEqual(75)
    }
    const unfolded = folded.replace(/\r\n /g, '')
    expect(unfolded).toBe(`SUMMARY:${long}`)
  })
})

describe('ICS: importação', () => {
  it('lê o que o próprio app exporta (ida e volta)', () => {
    const ics = buildIcs(
      [
        {
          uid: 'bloco-1',
          summary: 'Estudar, revisar',
          allDay: false,
          start: new Date('2026-12-17T09:00:00.000Z'),
          end: new Date('2026-12-17T10:00:00.000Z'),
        },
      ],
      NOW,
    )
    const result = parseIcs(ics, 'Europe/Lisbon')
    expect(result.skipped).toBe(0)
    expect(result.events).toEqual([
      {
        uid: 'bloco-1',
        title: 'Estudar, revisar',
        allDay: false,
        date: null,
        start: new Date('2026-12-17T09:00:00.000Z'),
        end: new Date('2026-12-17T10:00:00.000Z'),
      },
    ])
  })

  it('usa TZID do evento e o fuso padrão quando não há fuso', () => {
    const text = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'UID:a',
      'SUMMARY:Reunião',
      'DTSTART;TZID=Europe/Lisbon:20260701T090000',
      'DTEND;TZID=Europe/Lisbon:20260701T100000',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:b',
      'SUMMARY:Sem fuso',
      'DTSTART:20260701T090000',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n')
    const [first, second] = parseIcs(text, 'Europe/Lisbon').events
    expect(first?.start?.toISOString()).toBe('2026-07-01T08:00:00.000Z')
    expect(second?.start?.toISOString()).toBe('2026-07-01T08:00:00.000Z')
  })

  it('evento de dia inteiro vira data civil; sem início ou com data inválida é pulado', () => {
    const text = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'UID:dia',
      'SUMMARY:Feriado',
      'DTSTART;VALUE=DATE:20261225',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:sem-inicio',
      'SUMMARY:Sem início',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:data-ruim',
      'DTSTART:2026XX01T000000',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\n')
    const result = parseIcs(text, 'Europe/Lisbon')
    expect(result.events).toHaveLength(1)
    expect(result.events[0]).toMatchObject({ allDay: true, date: '2026-12-25', title: 'Feriado' })
    expect(result.skipped).toBe(2)
  })

  it('desfaz dobras de linha na leitura', () => {
    const text =
      'BEGIN:VEVENT\r\nUID:d\r\nSUMMARY:Texto muito\r\n  longo\r\nDTSTART;VALUE=DATE:20261224\r\nEND:VEVENT\r\n'
    expect(parseIcs(text, 'Europe/Lisbon').events[0]?.title).toBe('Texto muito longo')
  })
})
