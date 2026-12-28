import {
  PLACE_MATCHES_MAX,
  PlaceMatchSchema,
  TravelRouteSchema,
  type PlaceMatch,
  type TravelMode,
  type TravelRoute,
  type TravelTimeInput,
} from '@lifeos/contracts'
import { IntegrationError } from './service'

/**
 * openrouteservice (ADR-144). O endereço antigo, api.openrouteservice.org, foi desligado em 2026-11.
 * Vão só o texto do endereço e as coordenadas: os termos do serviço proíbem enviar dados pessoais.
 */
const HOST = 'https://api.heigit.org'
const TIMEOUT_MS = 10_000

const PROFILE: Record<TravelMode, string> = {
  carro: 'driving-car',
  'a-pe': 'foot-walking',
  bicicleta: 'cycling-regular',
}

/** 2009: sem rota entre os pontos. 2010: ponto longe de qualquer via. 2004: acima do limite de distância. */
const NO_ROUTE_CODES = [2004, 2009, 2010]

type Json = Record<string, unknown>
const record = (value: unknown): Json =>
  value !== null && typeof value === 'object' ? (value as Json) : {}
const first = (value: unknown): Json => record(Array.isArray(value) ? value[0] : null)

const unavailable = () =>
  new IntegrationError(
    'integration.exchange_failed',
    'O openrouteservice não respondeu. Tente de novo.',
  )

export function createOpenRouteService(deps: { fetch: typeof fetch; key: () => string }) {
  async function request(path: string, init: RequestInit = {}) {
    const key = deps.key().trim()
    if (!key) throw new IntegrationError('integration.not_configured')
    let response: Response
    try {
      response = await deps.fetch(`${HOST}${path}`, {
        ...init,
        headers: { authorization: key, 'content-type': 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    } catch {
      throw unavailable()
    }
    if (response.status === 401) throw new IntegrationError('integration.not_configured')
    // 429: limite por minuto. 403: limite do dia.
    if (response.status === 429 || response.status === 403) {
      throw new IntegrationError(
        'integration.rate_limited',
        'O limite de consultas ao openrouteservice foi atingido. Tente mais tarde.',
      )
    }
    const body = record(await response.json().catch(() => null))
    return { ok: response.ok, body }
  }

  async function searchPlaces(text: string): Promise<PlaceMatch[]> {
    const query = new URLSearchParams({ text, size: String(PLACE_MATCHES_MAX) })
    const { ok, body } = await request(`/pelias/v1/search?${query}`)
    if (!ok || !Array.isArray(body['features'])) throw unavailable()
    return body['features']
      .map((feature) => {
        const coordinates = record(record(feature)['geometry'])['coordinates']
        const [lng, lat] = Array.isArray(coordinates) ? coordinates : []
        const address = record(record(feature)['properties'])['label']
        return PlaceMatchSchema.safeParse({ address, lat, lng })
      })
      .flatMap((parsed) => (parsed.success ? [parsed.data] : []))
      .slice(0, PLACE_MATCHES_MAX)
  }

  /** Nulo quando o serviço diz que não há rota. Resposta sem tempo é falha, nunca zero. */
  async function travelTime({ mode, from, to }: TravelTimeInput): Promise<TravelRoute | null> {
    const { ok, body } = await request(`/openrouteservice/v2/directions/${PROFILE[mode]}/json`, {
      method: 'POST',
      body: JSON.stringify({
        coordinates: [
          [from.lng, from.lat],
          [to.lng, to.lat],
        ],
        instructions: false,
        geometry: false,
      }),
    })
    if (!ok) {
      if (NO_ROUTE_CODES.includes(Number(record(body['error'])['code']))) return null
      throw unavailable()
    }
    const summary = record(first(body['routes'])['summary'])
    const parsed = TravelRouteSchema.safeParse({
      seconds: summary['duration'],
      meters: summary['distance'],
    })
    if (!parsed.success) throw unavailable()
    return parsed.data
  }

  return { searchPlaces, travelTime }
}
