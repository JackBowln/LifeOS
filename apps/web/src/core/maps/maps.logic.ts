import type { PlaceMatch, TravelMode, TravelRoute } from '@lifeos/contracts'

/** Textos e paradas dos mapas (ADR-144). Funções puras. */

export const MODE_LABEL: Record<TravelMode, string> = {
  carro: 'De carro',
  'a-pe': 'A pé',
  bicicleta: 'De bicicleta',
}

const kilometers = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

export function durationText(seconds: number): string {
  const minutes = Math.round(seconds / 60)
  if (minutes < 1) return 'menos de 1 min'
  if (minutes < 60) return `${minutes} min`
  const rest = minutes % 60
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ''}`
}

export function distanceText(meters: number): string {
  return meters < 950
    ? `${Math.round(meters / 10) * 10} m`
    : `${kilometers.format(meters / 1000)} km`
}

export function routeText(route: TravelRoute | null): string {
  return route
    ? `${durationText(route.seconds)} · ${distanceText(route.meters)}`
    : 'sem rota entre estes locais'
}

export interface Stop {
  id: string
  title: string
  /** Nulo: o serviço não achou o endereço. */
  match: PlaceMatch | null
}
export type FoundStop = Stop & { match: PlaceMatch }

export const foundStops = (stops: readonly Stop[]): FoundStop[] =>
  stops.filter((stop): stop is FoundStop => stop.match !== null)

/** Trechos entre paradas seguidas; as sem endereço achado e as no mesmo ponto não formam trecho. */
export function legsOf(stops: readonly Stop[]): { from: FoundStop; to: FoundStop }[] {
  const found = foundStops(stops)
  return found.slice(1).flatMap((to, index) => {
    const from = found[index]!
    const same = from.match.lat === to.match.lat && from.match.lng === to.match.lng
    return same ? [] : [{ from, to }]
  })
}

/** O destino da viagem desfaz a dúvida entre lugares de mesmo nome. */
export function searchTextOf(place: string, destination: string): string {
  if (!destination) return place
  const has = place.toLocaleLowerCase('pt').includes(destination.toLocaleLowerCase('pt'))
  return has ? place : `${place}, ${destination}`
}
