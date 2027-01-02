import { describe, expect, it } from 'vitest'
import type { SpotifyTrack } from '@lifeos/contracts'
import type { Lyrics } from './lrclib'
import {
  cifraClubUrl,
  exactLyrics,
  partLines,
  searchTerms,
  trackFromState,
  trackRoute,
} from './track'

const ID = '4uLU6hMCjMI75M1A2tKUQC'
const track = (extra: Partial<SpotifyTrack> = {}): SpotifyTrack => ({
  name: 'Barco de papel',
  artist: 'Banda Teste, Outra Banda',
  album: null,
  imageUrl: null,
  mainArtist: { name: 'Banda Teste', url: 'https://open.spotify.com/artist/1', imageUrl: null },
  url: `https://open.spotify.com/track/${ID}`,
  durationMs: 200_400,
  progressMs: null,
  ...extra,
})
const lyrics = (id: number, extra: Partial<Lyrics> = {}): Lyrics => ({
  id,
  title: 'Barco de Papel',
  artist: 'Banda Teste',
  album: null,
  duration: 200,
  text: 'Verso inventado',
  lines: [],
  ...extra,
})

describe('página de tocar uma faixa (LIFE-94)', () => {
  it('leva a faixa no histórico e só aceita a do endereço', () => {
    const route = trackRoute(track())
    expect(route).toMatchObject({ params: { trackId: ID } })
    if (!route) return
    expect(trackFromState(route.state, ID)).toEqual(track())
    expect(trackFromState(route.state, 'x'.repeat(22))).toBeNull()
    for (const state of [null, {}, { track: '{' }, { track: '{"name":1}' }])
      expect(trackFromState(state, ID)).toBeNull()
    expect(trackRoute(track({ url: null }))).toBeNull()
  })

  it('busca pelo artista principal, sem remasterização nem participação', () => {
    const title = (name: string) => searchTerms(track({ name })).title
    expect(searchTerms(track()).artist).toBe('Banda Teste')
    expect(searchTerms(track({ mainArtist: null })).artist).toBe('Banda Teste, Outra Banda')
    expect(title('Barco - Remastered 2011')).toBe('Barco')
    expect(title('Barco - 2009 Remaster')).toBe('Barco')
    expect(title('Barco (feat. Ana)')).toBe('Barco')
    // Outra gravação: o nome fica, para não trazer a letra da versão errada.
    expect(title('Barco - Ao Vivo')).toBe('Barco - Ao Vivo')
    expect(title('Remaster')).toBe('Remaster')
  })

  it('letra exata exige título, artista e duração; na dúvida, ninguém escolhe pela pessoa', () => {
    const wanted = { title: 'Barco de papel', artist: 'Banda Teste', durationMs: 200_400 }
    const others = [
      lyrics(1, { duration: 230 }),
      lyrics(2, { artist: 'Cover' }),
      lyrics(3, { title: 'Barco' }),
      lyrics(4, { duration: null }),
    ]
    expect(exactLyrics(others, wanted)).toBeNull()
    expect(exactLyrics([...others, lyrics(5, { duration: 202 })], wanted)?.id).toBe(5)
    const timed = lyrics(6, { lines: [{ atMs: 0, text: 'Um' }] })
    expect(exactLyrics([lyrics(5), timed], wanted)?.id).toBe(6)
  })

  it('mostra as partes da base, com número só quando se repetem', () => {
    const lines = partLines([
      { kind: 'intro', number: 1, chords: ['C'] },
      { kind: 'verse', number: 1, chords: ['C', 'F#m'] },
      { kind: 'verse', number: 2, chords: ['G'] },
    ])
    expect(lines.flatMap((line) => (line.kind === 'section' ? line.text : []))).toEqual([
      'Intro',
      'Verso 1',
      'Verso 2',
    ])
    expect(lines[3]).toEqual({
      kind: 'line',
      words: [[{ chord: 'C', text: '' }], [{ chord: 'F#m', text: '' }]],
    })
    expect(partLines([{ kind: null, number: null, chords: ['C'] }])).toHaveLength(1)
  })

  it('monta a busca do Cifra Club', () => {
    expect(cifraClubUrl('Barco & mar', 'Banda')).toBe(
      'https://www.cifraclub.com.br/?q=Barco%20%26%20mar%20Banda',
    )
  })
})
