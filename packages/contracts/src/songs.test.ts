import { describe, expect, it } from 'vitest'
import { SpotifyControlInputSchema } from './integrations'
import { SONG_LISTS_MAX, SongDraftSchema, SongSchema } from './songs'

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
      favorite: false,
      lists: [],
    })
    expect(SongDraftSchema.safeParse({ title: ' ' }).success).toBe(false)
  })

  it('música gravada antes dos favoritos e listas continua válida (LIFE-36)', () => {
    const now = '2026-12-22T10:00:00.000Z'
    const antiga = {
      id: 'm1',
      ownerId: 'alice',
      state: 'active',
      createdBy: 'alice',
      updatedBy: 'alice',
      createdAt: now,
      updatedAt: now,
      version: 0,
      schemaVersion: 1,
      title: 'Asa Branca',
      artist: '',
      chart: '',
      chartSource: '',
      chartLicense: 'desconhecida',
      lyricsId: null,
      spotifyTrackId: null,
      searchKey: 'asa branca',
      deletedAt: null,
    }
    expect(SongSchema.parse(antiga)).toMatchObject({ favorite: false, lists: [] })
  })

  it('recusa lista sem nome, nome longo e listas demais (LIFE-36)', () => {
    const valid = (lists: string[]) => SongDraftSchema.safeParse({ title: 'X', lists }).success
    expect(valid([' Churrasco '])).toBe(true)
    expect(valid([' '])).toBe(false)
    expect(valid(['a'.repeat(61)])).toBe(false)
    expect(valid(Array.from({ length: SONG_LISTS_MAX + 1 }, (_, i) => `Lista ${i}`))).toBe(false)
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
