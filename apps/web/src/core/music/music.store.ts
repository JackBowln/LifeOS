import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { ListenBrainzListen } from '@lifeos/contracts'
import {
  IntegrationApiError,
  connectListenBrainz,
  listenBrainzRecent,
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
 * a cada carregamento e ficam só na memória desta tela.
 */
export const useMusicStore = defineStore('music', () => {
  /** Usuário conectado; nulo enquanto a conta não foi conectada. */
  const username = ref<string | null>(null)
  const listens = ref<ListenBrainzListen[]>([])
  const hasMore = ref(false)
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<string | null>(null)

  /** Primeira página, do zero. Usado ao abrir a tela e em "Atualizar". */
  async function load(): Promise<void> {
    loading.value = true
    error.value = null
    try {
      const data = await listenBrainzRecent({ count: MUSIC_PAGE_SIZE })
      username.value = data.username
      listens.value = mergeListens([], data.listens)
      hasMore.value = data.username !== null && data.listens.length === MUSIC_PAGE_SIZE
      loaded.value = true
    } catch (caught) {
      error.value = messageOf(caught)
    } finally {
      loading.value = false
    }
  }

  /** Página seguinte: escutas anteriores à mais antiga já mostrada. */
  async function loadMore(): Promise<void> {
    const oldest = listens.value.at(-1)
    if (!oldest || loading.value || !hasMore.value) return
    loading.value = true
    error.value = null
    try {
      const data = await listenBrainzRecent({
        count: MUSIC_PAGE_SIZE,
        before: oldest.listenedAt,
      })
      listens.value = mergeListens(listens.value, data.listens)
      hasMore.value = data.listens.length === MUSIC_PAGE_SIZE
    } catch (caught) {
      error.value = messageOf(caught)
    } finally {
      loading.value = false
    }
  }

  /** Conecta o nome de usuário público e carrega o histórico. Nenhum token é enviado. */
  async function connect(name: string): Promise<boolean> {
    loading.value = true
    error.value = null
    try {
      await connectListenBrainz({ username: name })
    } catch (caught) {
      error.value = messageOf(caught)
      loading.value = false
      return false
    }
    loading.value = false
    await load()
    return error.value === null
  }

  return { username, listens, hasMore, loading, loaded, error, load, loadMore, connect }
})
