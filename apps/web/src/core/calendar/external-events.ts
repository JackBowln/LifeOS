import type { CalendarEvent } from '@lifeos/contracts'
import { civilDateOf } from './zone'

/** Eventos que tocam o dia, no fuso da pessoa: primeiro os de dia inteiro, depois por horário. */
export function eventsOn(
  events: readonly CalendarEvent[],
  date: string,
  timeZone: string,
): CalendarEvent[] {
  return events
    .filter((event) => {
      // O fim é exclusivo. Um evento sem duração ainda conta no dia em que acontece.
      if (event.allDay) return event.start <= date && (date < event.end || date === event.start)
      const last = Math.max(Date.parse(event.start), Date.parse(event.end) - 1)
      return (
        civilDateOf(new Date(event.start), timeZone) <= date &&
        date <= civilDateOf(new Date(last), timeZone)
      )
    })
    .sort(
      (a, b) =>
        Number(b.allDay) - Number(a.allDay) ||
        a.start.localeCompare(b.start) ||
        a.title.localeCompare(b.title),
    )
}

/** Horário mostrado no dia. Em evento de vários dias, cada dia mostra só o que é dele. */
export function eventTimeText(event: CalendarEvent, date: string, timeZone: string): string {
  if (event.allDay) return 'Dia inteiro'
  const clock = new Intl.DateTimeFormat('pt-BR', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
  })
  const start = new Date(event.start)
  const end = new Date(event.end)
  const startsHere = civilDateOf(start, timeZone) === date
  const endsHere = civilDateOf(end, timeZone) === date
  if (startsHere && endsHere) {
    return event.start === event.end
      ? clock.format(start)
      : `${clock.format(start)} às ${clock.format(end)}`
  }
  if (startsHere) return `A partir de ${clock.format(start)}`
  if (endsHere) return `Até ${clock.format(end)}`
  return 'Dia inteiro'
}
