import { describe, expect, it } from 'vitest'
import { CalendarEventSchema, ConnectICloudInputSchema } from '@lifeos/contracts'
import { syncWindowAt } from './calendar-event'
import {
  calendarsFingerprint,
  icloudUrl,
  parseCalendarData,
  parseCalendars,
  parseICloudEvents,
} from './icloud'

const WINDOW = syncWindowAt(new Date('2026-03-20T10:00:00.000Z'))
const LISBON = `BEGIN:VTIMEZONE
TZID:Europe/Lisbon
BEGIN:DAYLIGHT
TZOFFSETFROM:+0000
TZOFFSETTO:+0100
DTSTART:19960331T010000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:+0100
TZOFFSETTO:+0000
DTSTART:19961027T020000
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
END:STANDARD
END:VTIMEZONE
`
const ics = (body: string, zones = '') =>
  `BEGIN:VCALENDAR\nVERSION:2.0\n${zones}${body.trim()}\nEND:VCALENDAR`
const read = (body: string, zones = '', timeZone = 'Europe/Lisbon') =>
  parseICloudEvents(ics(body, zones), {
    window: WINDOW,
    timeZone,
    addresses: ['mailto:ana@icloud.com'],
  })
const event = (...lines: string[]) =>
  ['BEGIN:VEVENT', 'UID:u1', 'SUMMARY:Aula', ...lines, 'END:VEVENT'].join('\n')

describe('eventos do iCloud', () => {
  it('série semanal mantém o horário local na troca de horário, com exclusão e ocorrência movida', () => {
    const events = read(
      [
        event(
          'DTSTART;TZID=Europe/Lisbon:20260324T180000',
          'DTEND;TZID=Europe/Lisbon:20260324T190000',
          'RRULE:FREQ=WEEKLY;COUNT=4',
          'EXDATE;TZID=Europe/Lisbon:20260407T180000',
        ),
        event(
          'RECURRENCE-ID;TZID=Europe/Lisbon:20260414T180000',
          'DTSTART;TZID=Europe/Lisbon:20260415T090000',
          'DTEND;TZID=Europe/Lisbon:20260415T100000',
        ),
      ].join('\n'),
      LISBON,
    )
    expect(events.map((entry) => entry.start).sort()).toEqual([
      '2026-03-24T18:00:00.000Z',
      '2026-03-31T17:00:00.000Z',
      '2026-04-15T08:00:00.000Z',
    ])
    expect(new Set(events.map((entry) => entry.id)).size).toBe(3)
    for (const entry of events) expect(CalendarEventSchema.safeParse(entry).success).toBe(true)
  })

  it('série antiga e sem fim traz só o período', () => {
    const events = read(event('DTSTART;VALUE=DATE:20000101', 'RRULE:FREQ=DAILY'))
    expect(events.length).toBeGreaterThan(200)
    expect(events.length).toBeLessThan(220)
    expect(events[0]).toMatchObject({ allDay: true, title: 'Aula' })
  })

  it('dia inteiro sem fim dura um dia; DURATION vale como fim', () => {
    expect(read(event('DTSTART;VALUE=DATE:20260401'))[0]).toMatchObject({
      start: '2026-04-01',
      end: '2026-04-02',
    })
    expect(read(event('DTSTART:20260401T100000Z', 'DURATION:PT90M'))[0]).toMatchObject({
      end: '2026-04-01T11:30:00.000Z',
    })
  })

  it('sem definição do fuso no arquivo, usa o nome dele; sem fuso, o da pessoa', () => {
    const start = (lines: string, zone?: string) => read(event(lines), '', zone)[0]?.start
    expect(start('DTSTART;TZID=America/Sao_Paulo:20260401T100000')).toBe('2026-04-01T13:00:00.000Z')
    expect(start('DTSTART:20260401T100000', 'Asia/Tokyo')).toBe('2026-04-01T01:00:00.000Z')
    expect(start('DTSTART;TZID=Inventado:20260401T100000')).toBe('2026-04-01T09:00:00.000Z')
  })

  it('cancelado e recusado pela própria pessoa ficam de fora; arquivo ilegível não derruba', () => {
    const at = 'DTSTART:20260401T100000Z'
    expect(read(event(at, 'STATUS:CANCELLED'))).toEqual([])
    expect(read(event(at, 'ATTENDEE;PARTSTAT=DECLINED:mailto:Ana@icloud.com'))).toEqual([])
    expect(read(event(at, 'ATTENDEE;PARTSTAT=DECLINED:mailto:bia@icloud.com'))).toHaveLength(1)
    const context = { window: WINDOW, timeZone: 'UTC', addresses: [] }
    expect(parseICloudEvents('não é um calendário', context)).toEqual([])
  })
})

describe('respostas do iCloud', () => {
  const HOME = 'https://p01-caldav.icloud.com/1/calendars/'
  const item = (href: string, type: string, comp: string) =>
    `<response><href>${href}</href><propstat><prop><resourcetype><collection/>${type}</resourcetype>
     <supported-calendar-component-set xmlns="urn:ietf:params:xml:ns:caldav"><comp name="${comp}"/></supported-calendar-component-set>
     <getctag xmlns="http://calendarserver.org/ns/">t1</getctag></prop><status>HTTP/1.1 200 OK</status></propstat>
     <propstat><prop><getctag/></prop><status>HTTP/1.1 404 Not Found</status></propstat></response>`
  const CAL = '<calendar xmlns="urn:ietf:params:xml:ns:caldav"/>'

  it('lista só calendários de eventos, dentro do iCloud', () => {
    const xml = `<?xml version="1.0"?><multistatus xmlns="DAV:">${[
      item('/1/calendars/', '', 'VEVENT'),
      item('/1/calendars/casa/', CAL, 'VEVENT'),
      item('/1/calendars/lembretes/', CAL, 'VTODO'),
      item('https://exemplo.com/roubo/', CAL, 'VEVENT'),
    ].join('')}</multistatus>`
    expect(parseCalendars(xml, HOME)).toEqual([{ url: `${HOME}casa/`, tag: 't1' }])
    expect(parseCalendars('<html>erro</html>', HOME)).toBeNull()
  })

  it('a senha só pode ir a endereços do iCloud', () => {
    expect(icloudUrl('https://p34-caldav.icloud.com:443/1/', HOME)).toBe(
      'https://p34-caldav.icloud.com/1/',
    )
    for (const href of [
      'http://p34-caldav.icloud.com/',
      'https://icloud.com.exemplo.com/',
      'https://exemploicloud.com/',
      'https://caldav.icloud.com@exemplo.com/',
      '//exemplo.com/',
    ]) {
      expect(icloudUrl(href, HOME), href).toBeNull()
    }
  })

  it('lê o calendário com muitas entidades de XML, em texto ou CDATA', () => {
    const data = (content: string) =>
      parseCalendarData(
        `<multistatus xmlns="DAV:"><response><href>/a</href><propstat><prop><C:calendar-data xmlns:C="urn:ietf:params:xml:ns:caldav">${content}</C:calendar-data></prop><status>HTTP/1.1 200 OK</status></propstat></response></multistatus>`,
      )
    expect(data(`A${'&amp;&#13;\n'.repeat(5000)}B`)?.[0]?.match(/&/g)).toHaveLength(5000)
    expect(data('A&#13;\nPão &amp;amp; café')).toEqual(['A\r\nPão &amp; café'])
    expect(data('<![CDATA[Pão & café]]>')).toEqual(['Pão & café'])
  })

  it('a impressão muda com o conteúdo e o fuso, e não existe sem a marca do servidor', () => {
    const list = [
      { url: 'a', tag: '1' },
      { url: 'b', tag: '2' },
    ]
    const base = calendarsFingerprint(list, 'UTC')
    expect(calendarsFingerprint([...list].reverse(), 'UTC')).toBe(base)
    expect(calendarsFingerprint(list, 'Europe/Lisbon')).not.toBe(base)
    expect(calendarsFingerprint([{ url: 'a', tag: '' }], 'UTC')).toBe('')
  })
})

describe('senha de app', () => {
  const parse = (password: string) =>
    ConnectICloudInputSchema.safeParse({ email: 'ana@icloud.com', password })

  it('aceita com ou sem hífens e recusa o que parece a senha principal', () => {
    for (const value of ['abcd-efgh-ijkl-mnop', 'ABCDEFGHIJKLMNOP', ' abcd efgh ijkl mnop ']) {
      expect(parse(value).data?.password).toBe('abcd-efgh-ijkl-mnop')
    }
    for (const value of ['Senha1234567890x', 'abcd-efgh', '']) {
      expect(parse(value).success, value).toBe(false)
    }
  })
})
