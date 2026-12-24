import type { Trip, TripItem } from '@lifeos/contracts'

/** Viagens (ADR-127). Funções puras sobre datas civis e centavos inteiros. */

const DAY_MS = 86_400_000
const dayFormat = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  timeZone: 'UTC',
})

/** Dias inteiros de uma data civil até outra; negativo quando a segunda vem antes. */
function daysBetween(from: string, to: string): number {
  return (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS
}

export const isPast = (trip: Pick<Trip, 'endDate'>, today: string): boolean => trip.endDate < today

/** Viagens fora da lixeira: as próximas, da mais perto à mais longe, e as passadas, da mais recente. */
export function tripsByTime(
  trips: readonly Trip[],
  today: string,
): Record<'next' | 'past', Trip[]> {
  const active = trips.filter((trip) => trip.state === 'active')
  return {
    next: active
      .filter((trip) => !isPast(trip, today))
      .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    past: active
      .filter((trip) => isPast(trip, today))
      .sort((a, b) => b.startDate.localeCompare(a.startDate)),
  }
}

export function whenText(trip: Pick<Trip, 'startDate' | 'endDate'>, today: string): string {
  const until = daysBetween(today, trip.startDate)
  if (until > 0) return until === 1 ? 'começa amanhã' : `começa em ${until} dias`
  if (isPast(trip, today)) return 'já terminou'
  return `dia ${1 - until} de ${daysBetween(trip.startDate, trip.endDate) + 1}`
}

export interface ItineraryDay {
  /** Nulo: itens ainda sem dia. */
  date: string | null
  label: string
  items: TripItem[]
}

/** Roteiro por dia, só com os dias que têm itens; sem horário vem primeiro, e sem dia, por último. */
export function itineraryOf(
  trip: Pick<Trip, 'id' | 'startDate' | 'endDate'>,
  items: readonly TripItem[],
): ItineraryDay[] {
  const days = new Map<string | null, TripItem[]>()
  for (const item of items) {
    if (item.tripId !== trip.id || item.state !== 'active') continue
    days.set(item.date, [...(days.get(item.date) ?? []), item])
  }
  return [...days]
    .sort(([a], [b]) => (a ?? '9999-99').localeCompare(b ?? '9999-99'))
    .map(([date, list]) => ({
      date,
      label: dayLabel(trip, date),
      items: list.sort(
        (a, b) =>
          (a.time ?? '').localeCompare(b.time ?? '') || a.createdAt.localeCompare(b.createdAt),
      ),
    }))
}

function dayLabel(trip: Pick<Trip, 'startDate' | 'endDate'>, date: string | null): string {
  if (!date) return 'Sem dia definido'
  const name = dayFormat.format(new Date(`${date}T00:00:00Z`))
  const inside = date >= trip.startDate && date <= trip.endDate
  return inside
    ? `Dia ${daysBetween(trip.startDate, date) + 1}: ${name}`
    : `${name[0]!.toUpperCase()}${name.slice(1)}, fora das datas da viagem`
}

/** Soma dos custos previstos do roteiro. */
export function plannedCents(tripId: string, items: readonly TripItem[]): number {
  return items
    .filter((item) => item.tripId === tripId && item.state === 'active')
    .reduce((sum, item) => sum + (item.costCents ?? 0), 0)
}
