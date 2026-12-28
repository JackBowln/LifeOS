import { describe, expect, it, vi } from 'vitest'
import { createOpenRouteService } from './openrouteservice'

const from = { lat: 41.15, lng: -8.61 }
const to = { lat: 41.14, lng: -8.6 }

function setup(body: unknown, status = 200, key = 'chave') {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(body, { status }))
  return { fetch, service: createOpenRouteService({ fetch, key: () => key }) }
}

describe('openrouteservice', () => {
  it('busca o endereço e ignora resultado sem coordenada ou sem nome', async () => {
    const { fetch, service } = setup({
      features: [
        {
          geometry: { coordinates: [-8.606, 41.149] },
          properties: { label: 'Mercado do Bolhão, Porto, Portugal' },
        },
        { geometry: { coordinates: [] }, properties: { label: 'Sem ponto' } },
        { geometry: { coordinates: [-8, 41] }, properties: {} },
      ],
    })
    expect(await service.searchPlaces('Mercado & Bolhão')).toEqual([
      { address: 'Mercado do Bolhão, Porto, Portugal', lat: 41.149, lng: -8.606 },
    ])
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('https://api.heigit.org/pelias/v1/search?text=Mercado+%26+Bolh%C3%A3o&size=5')
    expect(init?.headers).toMatchObject({ authorization: 'chave' })
  })

  it('pede a rota em longitude e latitude, no perfil do modo', async () => {
    const { fetch, service } = setup({
      routes: [{ summary: { distance: 2100.4, duration: 480.2 } }],
    })
    expect(await service.travelTime({ mode: 'a-pe', from, to })).toEqual({
      seconds: 480.2,
      meters: 2100.4,
    })
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('https://api.heigit.org/openrouteservice/v2/directions/foot-walking/json')
    expect(JSON.parse(String(init?.body)).coordinates).toEqual([
      [-8.61, 41.15],
      [-8.6, 41.14],
    ])
  })

  it('sem rota entre os pontos devolve nulo', async () => {
    const { service } = setup({ error: { code: 2010, message: 'x' } }, 404)
    expect(await service.travelTime({ mode: 'carro', from, to })).toBeNull()
  })

  it.each([
    ['resposta sem tempo', { routes: [{ summary: {} }] }, 200, 'integration.exchange_failed'],
    ['erro do serviço', { error: { code: 2099 } }, 500, 'integration.exchange_failed'],
    ['limite por minuto', {}, 429, 'integration.rate_limited'],
    ['limite do dia', {}, 403, 'integration.rate_limited'],
    ['chave recusada', {}, 401, 'integration.not_configured'],
  ])('%s vira erro, nunca um tempo', async (_name, body, status, code) => {
    const { service } = setup(body, status)
    await expect(service.travelTime({ mode: 'carro', from, to })).rejects.toMatchObject({ code })
  })

  it('sem chave não chama o serviço; sem rede avisa', async () => {
    const semChave = setup({}, 200, ' ')
    await expect(semChave.service.searchPlaces('Porto')).rejects.toMatchObject({
      code: 'integration.not_configured',
    })
    expect(semChave.fetch).not.toHaveBeenCalled()
    const semRede = setup({})
    semRede.fetch.mockRejectedValue(new TypeError('fetch failed'))
    await expect(semRede.service.searchPlaces('Porto')).rejects.toMatchObject({
      code: 'integration.exchange_failed',
    })
  })
})
