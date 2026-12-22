import { describe, expect, it } from 'vitest'
import { SpotifyControlInputSchema } from './integrations'
import { SongDraftSchema } from './songs'

describe('música guardada (ADR-092)', () => {
  it('só o título é obrigatório', () => {
    expect(SongDraftSchema.parse({ title: '  Asa Branca ' })).toEqual({
      title: 'Asa Branca',
      artist: '',
      chart: '',
      chartSource: '',
      chartLicense: 'desconhecida',
      lyricsId: null,
      spotifyTrackId: null,
    })
    expect(SongDraftSchema.safeParse({ title: ' ' }).success).toBe(false)
  })

  it('cifra exige a origem; cifra em branco não', () => {
    const semOrigem = SongDraftSchema.safeParse({ title: 'X', chart: 'C G', chartSource: '  ' })
    expect(semOrigem.error?.issues[0]?.message).toBe('Informe de onde veio a cifra')
    expect(SongDraftSchema.safeParse({ title: 'X', chart: ' \n' }).success).toBe(true)
    expect(
      SongDraftSchema.safeParse({ title: 'X', chart: 'C G', chartSource: 'Eu tirei' }).success,
    ).toBe(true)
  })
})

describe('comando de reprodução com faixa', () => {
  it('aceita faixa só em play, e só identificador do Spotify', () => {
    const trackId = '4uLU6hMCjMI75M1A2tKUQC'
    expect(SpotifyControlInputSchema.safeParse({ action: 'play' }).success).toBe(true)
    expect(SpotifyControlInputSchema.safeParse({ action: 'play', trackId }).success).toBe(true)
    expect(SpotifyControlInputSchema.safeParse({ action: 'pause', trackId }).success).toBe(false)
    expect(SpotifyControlInputSchema.safeParse({ action: 'play', trackId: 'a/../b' }).success).toBe(
      false,
    )
  })
})
