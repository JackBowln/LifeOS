import { describe, expect, it } from 'vitest'
import type { ListenBrainzListen } from '@lifeos/contracts'
import { distinctArtists, mergeListens, topArtists, topTracks } from './music.logic'

const listen = (
  listenedAt: number,
  artist: string,
  track: string,
  coverUrl: string | null = null,
): ListenBrainzListen => ({ listenedAt, artist, track, release: null, coverUrl })

describe('mergeListens', () => {
  it('não repete escutas que aparecem em duas páginas e ordena do mais recente', () => {
    const first = [listen(300, 'Radiohead', 'Creep'), listen(200, 'Bjork', 'Army')]
    const second = [listen(200, 'Bjork', 'Army'), listen(100, 'Caetano', 'Sampa')]
    expect(mergeListens(first, second).map((l) => l.listenedAt)).toEqual([300, 200, 100])
  })

  it('a mesma faixa em instantes diferentes são duas escutas', () => {
    const merged = mergeListens(
      [listen(300, 'Radiohead', 'Creep')],
      [listen(200, 'Radiohead', 'Creep')],
    )
    expect(merged).toHaveLength(2)
  })
})

describe('topArtists', () => {
  it('conta escutas por artista e ordena pelas mais tocadas', () => {
    const listens = [
      listen(1, 'Bjork', 'Army'),
      listen(2, 'Radiohead', 'Creep'),
      listen(3, 'Radiohead', 'Karma Police'),
    ]
    expect(topArtists(listens)).toEqual([
      { artist: 'Radiohead', plays: 2 },
      { artist: 'Bjork', plays: 1 },
    ])
  })

  it('empate vai para a ordem alfabética e o limite é respeitado', () => {
    const listens = [listen(1, 'Zeca', 'a'), listen(2, 'Ana', 'b'), listen(3, 'Bia', 'c')]
    expect(topArtists(listens, 2).map((r) => r.artist)).toEqual(['Ana', 'Bia'])
  })
})

describe('topTracks', () => {
  it('agrupa por artista e faixa, sem misturar faixas de nome igual de artistas diferentes', () => {
    const listens = [
      listen(1, 'Radiohead', 'Creep'),
      listen(2, 'Radiohead', 'Creep'),
      listen(3, 'Outra Banda', 'Creep'),
    ]
    expect(topTracks(listens)).toEqual([
      { artist: 'Radiohead', track: 'Creep', plays: 2, coverUrl: null },
      { artist: 'Outra Banda', track: 'Creep', plays: 1, coverUrl: null },
    ])
  })

  it('usa a capa da escuta mais recente que tem capa', () => {
    const listens = [
      listen(3, 'Radiohead', 'Creep'),
      listen(2, 'Radiohead', 'Creep', 'https://capa/nova'),
      listen(1, 'Radiohead', 'Creep', 'https://capa/antiga'),
    ]
    expect(topTracks(listens)[0]?.coverUrl).toBe('https://capa/nova')
  })
})

describe('distinctArtists', () => {
  it('conta artistas, não escutas', () => {
    const listens = [listen(1, 'Bjork', 'a'), listen(2, 'Bjork', 'b'), listen(3, 'Caetano', 'c')]
    expect(distinctArtists(listens)).toBe(2)
    expect(distinctArtists([])).toBe(0)
  })
})
