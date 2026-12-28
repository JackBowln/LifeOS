import { defineStore } from 'pinia'
import { ref } from 'vue'
import { PlaceDraftSchema, PlaceSchema, searchKeyOf, type Place } from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { controlFieldsFor } from '@/core/organization/organization.logic'
import { createOrg, subscribeOrg, updateOrg } from '@/core/organization/organization.repo'
import { ValidationError } from '@/core/work/work.store'
import { ExpectedError, newRecordId, type Subscription } from '@/core/work/work.repo'

/** Locais do espaço (ADR-144), em workspaces/{id}/places. */
export const usePlacesStore = defineStore('places', () => {
  const places = ref<Place[]>([])
  const error = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  const loaded = ref(false)
  let workspaceId: string | null = null
  let subscription: Subscription | null = null

  function start(id: string): void {
    if (id === workspaceId) return
    stop()
    workspaceId = id
    subscription = subscribeOrg({ workspaceId: id }, 'places', PlaceSchema, {
      onData(list) {
        places.value = list
        loaded.value = true
      },
      onError(message) {
        error.value = message
      },
    })
  }

  function stop(): void {
    subscription?.()
    subscription = null
    workspaceId = null
    places.value = []
    loaded.value = false
    error.value = null
    actionError.value = null
  }

  async function write(
    current: Place | null,
    fieldsOf: () => Record<string, unknown>,
    fallback: string,
  ): Promise<boolean> {
    isBusy.value = true
    actionError.value = null
    try {
      const by = useAuthStore().user?.uid
      if (!workspaceId || !by) throw new ValidationError('Entre na sua conta para continuar.')
      const owner = { workspaceId }
      const now = new Date().toISOString()
      const fields = fieldsOf()
      if (current) await updateOrg(owner, 'places', current.id, current.version, fields, by, now)
      else {
        const id = newRecordId()
        await createOrg(owner, 'places', id, { ...controlFieldsFor(owner, id, by, now), ...fields })
      }
      return true
    } catch (cause) {
      const keepMessage = cause instanceof ValidationError || cause instanceof ExpectedError
      actionError.value = keepMessage ? cause.message : fallback
      return false
    } finally {
      isBusy.value = false
    }
  }

  function save(current: Place | null, input: unknown): Promise<boolean> {
    return write(
      current,
      () => {
        const result = PlaceDraftSchema.safeParse(input)
        if (!result.success)
          throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
        return { ...result.data, searchKey: searchKeyOf(result.data.name, result.data.address) }
      },
      'Não foi possível salvar o local agora.',
    )
  }

  /** Vai para a lixeira ou volta dela. */
  function setState(place: Place, state: 'active' | 'deleted'): Promise<boolean> {
    return write(
      place,
      () => ({ state, deletedAt: state === 'deleted' ? new Date().toISOString() : null }),
      'Não foi possível atualizar agora.',
    )
  }

  return { places, error, actionError, isBusy, loaded, start, stop, save, setState }
})
