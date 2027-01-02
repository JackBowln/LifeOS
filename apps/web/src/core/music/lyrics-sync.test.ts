import { describe, expect, it } from 'vitest'
import type { SpotifyPlayback } from '@lifeos/contracts'
import { isOnTrack, lineAt, positionMs, timedLines } from './lyrics-sync'

const ID = '4uLU6hMCjMI75M1A2tKUQC'
const AT = '2027-01-02T10:00:00.000Z'
const playback = (
  state: SpotifyPlayback['state'],
  progressMs: number | null = 42_000,
): SpotifyPlayback => ({
  connected: true,
  state,
  track: {
    name: 'Barco',
    artist: 'Banda Teste',
    album: null,
    imageUrl: null,
    mainArtist: null,
    url: `https://open.spotify.com/track/${ID}`,
    durationMs: 200_000,
    progressMs,
  },
  playedAt: null,
  fetchedAt: AT,
  canControl: true,
  issue: null,
})

describe('letra que acompanha a faixa (LIFE-95)', () => {
  it('lê os tempos, em ordem, com verso repetido e trecho sem voz', () => {
    expect(
      timedLines('[ar:Banda]\n[00:01.5] Um\n[00:10.00][01:02.25]Refrão\n[00:20] \nsem tempo'),
    ).toEqual([
      { atMs: 1500, text: 'Um' },
      { atMs: 10_000, text: 'Refrão' },
      { atMs: 20_000, text: '' },
      { atMs: 62_250, text: 'Refrão' },
    ])
    expect(timedLines('')).toEqual([])
  })

  it('acha o verso do momento, e nenhum antes do primeiro', () => {
    const lines = timedLines('[00:01.00]Um\n[00:05.00]Dois')
    expect([0, 1000, 4999, 5000, 99_000].map((at) => lineAt(lines, at))).toEqual([-1, 0, 0, 1, 1])
  })

  it('a posição anda só com a faixa tocando, e nunca para trás', () => {
    const later = Date.parse(AT) + 3000
    expect(positionMs(playback('playing'), later)).toBe(45_000)
    expect(positionMs(playback('paused'), later)).toBe(42_000)
    expect(positionMs(playback('playing'), Date.parse(AT) - 5000)).toBe(42_000)
  })

  it('só vale a faixa da página, em reprodução e com posição', () => {
    expect(isOnTrack(playback('playing'), ID)).toBe(true)
    expect(isOnTrack(playback('paused'), ID)).toBe(true)
    expect(isOnTrack(playback('playing'), '1111111111111111111111')).toBe(false)
    expect(isOnTrack(playback('last'), ID)).toBe(false)
    expect(isOnTrack(playback('playing', null), ID)).toBe(false)
    expect(isOnTrack(null, ID)).toBe(false)
  })
})
