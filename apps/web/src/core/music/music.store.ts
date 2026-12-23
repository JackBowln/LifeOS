import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import type {
  ListenBrainzListen,
  SpotifyAction,
  SpotifyPlayback,
  SpotifyRecent,
} from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import {
  IntegrationApiError,
  connectListenBrainz,
  listenBrainzRecent,
  spotifyControl,
  spotifyPlayback,
  spotifyRecent,
} from '@/core/integrations/integrations.api'
import { mergeListens } from './music.logic'

/** Escutas por página. O limite da API é 50; 25 mantém a lista curta no celular. */
export const MUSIC_PAGE_SIZE = 25

const GENERIC = 'Não foi possível carregar agora. Tente novamente.'

function messageOf(error: unknown): string {
  return error instanceof IntegrationApiError ? error.message : GENERIC
}

/**
 * Histórico de música pelo ListenBrainz (ADR-052). Nada é guardado aqui: as escutas vêm do backend
 * a cada carregamento e ficam só na memória, até a pessoa sair ou trocar a conta conectada.
 */
export const useMusicStore = defineStore('music', () => {
  /** Usuário conectado; nulo enquanto a conta não foi conectada. */
  const username = ref<string | null>(null)
  const listens = ref<ListenBrainzListen[]>([])
  const hasMore = ref(false)
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<string | null>(null)

  /** Muda quando a conta muda: resposta pedida pela conta anterior é descartada. */
  let session = 0

  /** Primeira página, do zero. Usado ao abrir a tela e em "Atualizar". */
  async function load(): Promise<void> {
    loading.value = true
    error.value = null
    const asked = session
    try {
      const data = await listenBrainzRecent({ count: MUSIC_PAGE_SIZE })
      if (asked !== session) return
      username.value = data.username
      listens.value = mergeListens([], data.listens)
      hasMore.value = data.username !== null && data.listens.length === MUSIC_PAGE_SIZE
      loaded.value = true
    } catch (caught) {
      if (asked !== session) return
      error.value = messageOf(caught)
    } finally {
      if (asked === session) loading.value = false
    }
  }

  /** Página seguinte: escutas anteriores à mais antiga já mostrada. */
  async function loadMore(): Promise<void> {
    const oldest = listens.value.at(-1)
    if (!oldest || loading.value || !hasMore.value) return
    loading.value = true
    error.value = null
    const asked = session
    try {
      const data = await listenBrainzRecent({
        count: MUSIC_PAGE_SIZE,
        before: oldest.listenedAt,
      })
      if (asked !== session) return
      listens.value = mergeListens(listens.value, data.listens)
      hasMore.value = data.listens.length === MUSIC_PAGE_SIZE
    } catch (caught) {
      if (asked !== session) return
      error.value = messageOf(caught)
    } finally {
      if (asked === session) loading.value = false
    }
  }

  /** Conecta o nome de usuário público e carrega o histórico. Nenhum token é enviado. */
  async function connect(name: string): Promise<boolean> {
    loading.value = true
    error.value = null
    const asked = session
    try {
      await connectListenBrainz({ username: name })
    } catch (caught) {
      if (asked !== session) return false
      error.value = messageOf(caught)
      loading.value = false
      return false
    }
    if (asked !== session) return false
    loading.value = false
    await load()
    return error.value === null
  }

  /** Estado do Spotify. Nulo até a primeira resposta. Nada é guardado aqui além disso. */
  const spotify = ref<SpotifyPlayback | null>(null)
  const spotifyError = ref<string | null>(null)
  const spotifyBusy = ref(false)

  async function loadSpotify(): Promise<void> {
    const asked = session
    try {
      const data = await spotifyPlayback()
      if (asked !== session) return
      spotify.value = data
      spotifyError.value = null
    } catch (caught) {
      if (asked !== session) return
      spotifyError.value = messageOf(caught)
    }
  }

  /** Faixas recentes. Nulo até a primeira carga; não entra na atualização periódica (cota). */
  const recent = ref<SpotifyRecent | null>(null)

  async function loadSpotifyRecent(): Promise<void> {
    const asked = session
    try {
      const data = await spotifyRecent()
      if (asked !== session) return
      recent.value = data
      spotifyError.value = null
    } catch (caught) {
      if (asked !== session) return
      spotifyError.value = messageOf(caught)
    }
  }

  /** Play (retoma ou toca `trackId`), pausa, próxima ou anterior. Se falhar, o erro fica visível e o estado anterior é mantido. */
  async function controlSpotify(action: SpotifyAction, trackId?: string): Promise<void> {
    spotifyBusy.value = true
    spotifyError.value = null
    const asked = session
    try {
      const data = await spotifyControl(action, trackId)
      if (asked !== session) return
      spotify.value = data
    } catch (caught) {
      if (asked !== session) return
      spotifyError.value = messageOf(caught)
    } finally {
      if (asked === session) spotifyBusy.value = false
    }
  }

  /** Esquece tudo da conta anterior. Usado ao sair e ao trocar uma conta em Configurações. */
  function reset(): void {
    session += 1
    username.value = null
    listens.value = []
    hasMore.value = false
    loading.value = false
    loaded.value = false
    error.value = null
    spotify.value = null
    spotifyError.value = null
    spotifyBusy.value = false
    recent.value = null
  }

  watch(() => useAuthStore().user?.uid, reset, { flush: 'sync' })

  return {
    reset,
    username,
    listens,
    hasMore,
    loading,
    loaded,
    error,
    load,
    loadMore,
    connect,
    spotify,
    spotifyError,
    spotifyBusy,
    recent,
    loadSpotify,
    loadSpotifyRecent,
    controlSpotify,
  }
})
