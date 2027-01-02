import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import {
  SongDraftSchema,
  SongSchema,
  SongScoreDraftSchema,
  SongScoreSchema,
  songSearchKey,
  type Song,
  type SongDraft,
  type SongScore,
} from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { controlFieldsFor } from '@/core/organization/organization.logic'
import {
  createOrg,
  deleteOrg,
  subscribeOrg,
  updateOrg,
} from '@/core/organization/organization.repo'
import { ValidationError } from '@/core/work/work.store'
import { ExpectedError, newRecordId, type Subscription } from '@/core/work/work.repo'

/** Músicas guardadas (ADR-092), privadas em users/{uid}/songs. */
export const useSongsStore = defineStore('songs', () => {
  const songs = ref<Song[]>([])
  const loaded = ref(false)
  const error = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  let uid: string | null = null
  let unsubscribe: Subscription | null = null

  function start(id: string): void {
    if (id === uid) return
    stop()
    uid = id
    unsubscribe = subscribeOrg({ uid: id }, 'songs', SongSchema, {
      onData(list) {
        songs.value = list
        loaded.value = true
        error.value = null
      },
      onError(message) {
        error.value = message
      },
    })
  }

  function stop(): void {
    unsubscribe?.()
    unsubscribe = null
    uid = null
    songs.value = []
    loaded.value = false
    error.value = null
    actionError.value = null
  }

  async function run<T>(action: (by: string) => Promise<T>): Promise<T | null> {
    isBusy.value = true
    actionError.value = null
    try {
      if (!uid) throw new ValidationError('Entre na sua conta para continuar.')
      return await action(uid)
    } catch (cause) {
      const keepMessage = cause instanceof ValidationError || cause instanceof ExpectedError
      actionError.value = keepMessage ? cause.message : 'Não foi possível salvar a música agora.'
      return null
    } finally {
      isBusy.value = false
    }
  }

  function parse(input: unknown): SongDraft & { searchKey: string } {
    const result = SongDraftSchema.safeParse(input)
    if (!result.success)
      throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
    return { ...result.data, searchKey: songSearchKey(result.data) }
  }

  /** Devolve o id criado, ou nulo quando falha. */
  function create(input: unknown): Promise<string | null> {
    return run(async (by) => {
      const fields = parse(input)
      const id = newRecordId()
      await createOrg({ uid: by }, 'songs', id, {
        ...controlFieldsFor({ ownerId: by }, id, by, new Date().toISOString()),
        ...fields,
      })
      return id
    })
  }

  async function write(song: Song, changes: (now: string) => Record<string, unknown>) {
    const done = await run(async (by) => {
      const now = new Date().toISOString()
      await updateOrg({ uid: by }, 'songs', song.id, song.version, changes(now), by, now)
      return true
    })
    return done === true
  }

  /** `song` é a versão que a pessoa estava editando: se mudou em outra aba, vira conflito. */
  function update(song: Song, changes: Partial<SongDraft>): Promise<boolean> {
    return write(song, () => {
      const { title, artist, chart, chartSource, chartLicense, lyricsId } = song
      const { spotifyTrackId, favorite, lists } = song
      return parse({
        title,
        artist,
        chart,
        chartSource,
        chartLicense,
        lyricsId,
        spotifyTrackId,
        favorite,
        lists,
        ...changes,
      })
    })
  }

  function setState(song: Song, state: 'active' | 'deleted'): Promise<boolean> {
    return write(song, (now) => ({ state, deletedAt: state === 'deleted' ? now : null }))
  }

  /** Assina a partitura de uma música (ADR-170). Só ela: o arquivo pode ter centenas de KB. */
  function watchScore(
    songId: string,
    handlers: { onData(score: SongScore | null): void; onError(message: string): void },
  ): Subscription {
    if (!uid) throw new ValidationError('Entre na sua conta para continuar.')
    return subscribeOrg(
      { uid },
      'songScores',
      SongScoreSchema,
      { onData: ([score]) => handlers.onData(score ?? null), onError: handlers.onError },
      { field: 'id', value: songId },
    )
  }

  async function addScore(songId: string, input: unknown): Promise<boolean> {
    const done = await run(async (by) => {
      const result = SongScoreDraftSchema.safeParse(input)
      if (!result.success)
        throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
      await createOrg({ uid: by }, 'songScores', songId, {
        ...controlFieldsFor({ ownerId: by }, songId, by, new Date().toISOString()),
        ...result.data,
        searchKey: '',
      })
      return true
    })
    return done === true
  }

  async function removeScore(songId: string): Promise<boolean> {
    const done = await run(async (by) => {
      await deleteOrg({ uid: by }, 'songScores', songId)
      return true
    })
    return done === true
  }

  return {
    songs,
    loaded,
    error,
    actionError,
    isBusy,
    start,
    stop,
    create,
    update,
    setState,
    watchScore,
    addScore,
    removeScore,
  }
})

/** Liga as músicas à conta de quem entrou. */
export function useSongsData(): void {
  const auth = useAuthStore()
  const songs = useSongsStore()
  watch(
    () => auth.user?.uid ?? null,
    (uid) => (uid ? songs.start(uid) : songs.stop()),
    { immediate: true },
  )
}
