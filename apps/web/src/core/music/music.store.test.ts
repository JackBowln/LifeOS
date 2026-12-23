import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore, type AuthUser } from '@/core/auth/auth.store'
import {
  listenBrainzRecent,
  spotifyPlayback,
  spotifyRecent,
} from '@/core/integrations/integrations.api'
import { useMusicStore } from './music.store'

vi.mock('@/core/integrations/integrations.api', () => ({
  IntegrationApiError: class extends Error {},
  connectListenBrainz: vi.fn(),
  listenBrainzRecent: vi.fn(),
  spotifyControl: vi.fn(),
  spotifyPlayback: vi.fn(),
  spotifyRecent: vi.fn(),
}))

const account = (uid: string): AuthUser => ({
  uid,
  email: null,
  emailVerified: true,
  displayName: null,
  providerIds: [],
})
const playback = { connected: true, state: 'playing' } as Awaited<
  ReturnType<typeof spotifyPlayback>
>
const recent = { connected: true, items: [], issue: null }
const listen = { listenedAt: 1, artist: 'A', track: 'B', release: null, coverUrl: null }

describe('troca de conta (LIFE-24)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(spotifyPlayback).mockResolvedValue(playback)
    vi.mocked(spotifyRecent).mockResolvedValue(recent)
    vi.mocked(listenBrainzRecent).mockResolvedValue({ username: 'ana', listens: [listen] })
  })

  it('sair ou entrar com outra conta apaga Spotify e ListenBrainz da memória', async () => {
    const auth = useAuthStore()
    auth.user = account('ana')
    const music = useMusicStore()
    await Promise.all([music.load(), music.loadSpotify(), music.loadSpotifyRecent()])
    expect(music.spotify).toEqual(playback)
    expect(music.listens).toHaveLength(1)

    // Mesma conta com dados novos (e-mail confirmado): nada se perde.
    auth.user = { ...account('ana'), displayName: 'Ana' }
    expect(music.spotify).toEqual(playback)

    auth.user = account('bia')
    expect(music.spotify).toBeNull()
    expect(music.recent).toBeNull()
    expect(music.username).toBeNull()
    expect(music.listens).toEqual([])
    expect(music.loaded).toBe(false)
  })

  it('resposta atrasada da conta anterior é descartada, inclusive a falha', async () => {
    const auth = useAuthStore()
    auth.user = account('ana')
    const music = useMusicStore()
    let answer: (value: typeof playback) => void = () => {}
    let refuse: (reason: Error) => void = () => {}
    vi.mocked(spotifyPlayback).mockReturnValue(new Promise((resolve) => (answer = resolve)))
    vi.mocked(listenBrainzRecent).mockReturnValue(new Promise((_, reject) => (refuse = reject)))
    const late = [music.loadSpotify(), music.load()]
    auth.user = account('bia')
    answer(playback)
    refuse(new Error('falhou'))
    await Promise.all(late)
    expect(music.spotify).toBeNull()
    expect(music.error).toBeNull()
  })
})
