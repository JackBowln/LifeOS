import { describe, expect, it } from 'vitest'
import {
  distanceText,
  durationText,
  legsOf,
  routeText,
  searchTextOf,
  type Stop,
} from './maps.logic'

const stop = (id: string, lat: number | null): Stop => ({
  id,
  title: id,
  match: lat === null ? null : { address: id, lat, lng: -8 },
})

describe('mapas e deslocamento', () => {
  it('escreve tempo e distância', () => {
    expect([20, 480, 3599, 3600, 5400].map(durationText)).toEqual([
      'menos de 1 min',
      '8 min',
      '1 h',
      '1 h',
      '1 h 30 min',
    ])
    expect([124, 949, 2140, 312_000].map(distanceText)).toEqual([
      '120 m',
      '950 m',
      '2,1 km',
      '312 km',
    ])
    expect(routeText(null)).toBe('sem rota entre estes locais')
  })

  it('liga só paradas com endereço achado e em pontos diferentes', () => {
    const legs = legsOf([stop('a', 1), stop('b', null), stop('c', 2), stop('d', 2), stop('e', 3)])
    expect(legs.map(({ from, to }) => from.id + to.id)).toEqual(['ac', 'de'])
    expect(legsOf([stop('a', 1)])).toEqual([])
  })

  it('junta o destino ao local, sem repetir', () => {
    expect(searchTextOf('Mercado do Bolhão', 'Porto')).toBe('Mercado do Bolhão, Porto')
    expect(searchTextOf('Mercado do Bolhão, porto', 'Porto')).toBe('Mercado do Bolhão, porto')
    expect(searchTextOf('Museu', '')).toBe('Museu')
  })
})
