import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { z } from 'zod'
import {
  TripDraftSchema,
  TripItemDraftSchema,
  TripItemSchema,
  TripSchema,
  searchKeyOf,
  type Trip,
  type TripItem,
} from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { controlFieldsFor } from '@/core/organization/organization.logic'
import { createOrg, subscribeOrg, updateOrg } from '@/core/organization/organization.repo'
import { ValidationError } from '@/core/work/work.store'
import { ExpectedError, newRecordId, type Subscription } from '@/core/work/work.repo'

/** Viagens do espaço (ADR-127), em workspaces/{id}/trips, com o roteiro em tripItems. */
export const useTravelStore = defineStore('travel', () => {
  const trips = ref<Trip[]>([])
  const items = ref<TripItem[]>([])
  const error = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  /** Verdadeiro quando a primeira lista de viagens já chegou. */
  const loaded = ref(false)
  let workspaceId: string | null = null
  let subs: Subscription[] = []

  function onError(message: string): void {
    error.value = message
  }

  function start(id: string): void {
    if (id === workspaceId) return
    stop()
    workspaceId = id
    subs = [
      subscribeOrg({ workspaceId: id }, 'trips', TripSchema, {
        onData(list) {
          trips.value = list
          loaded.value = true
        },
        onError,
      }),
      subscribeOrg({ workspaceId: id }, 'tripItems', TripItemSchema, {
        onData(list) {
          items.value = list
        },
        onError,
      }),
    ]
  }

  function stop(): void {
    subs.forEach((unsubscribe) => unsubscribe())
    subs = []
    workspaceId = null
    trips.value = []
    items.value = []
    loaded.value = false
    error.value = null
    actionError.value = null
  }

  function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
    const result = schema.safeParse(input)
    if (!result.success)
      throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
    return result.data
  }

  /** Cria quando não há registro atual; senão, atualiza com a versão esperada. */
  async function write(
    name: 'trips' | 'tripItems',
    current: { id: string; version: number } | null,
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
      if (current) await updateOrg(owner, name, current.id, current.version, fields, by, now)
      else {
        const id = newRecordId()
        await createOrg(owner, name, id, { ...controlFieldsFor(owner, id, by, now), ...fields })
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

  function saveTrip(current: Trip | null, input: unknown): Promise<boolean> {
    return write(
      'trips',
      current,
      () => {
        const draft = parse(TripDraftSchema, input)
        return { ...draft, searchKey: searchKeyOf(draft.title, draft.destination, draft.notes) }
      },
      'Não foi possível salvar a viagem agora.',
    )
  }

  function saveItem(current: TripItem | null, input: unknown): Promise<boolean> {
    return write(
      'tripItems',
      current,
      () => {
        const draft = parse(TripItemDraftSchema, input)
        return { ...draft, searchKey: searchKeyOf(draft.title, draft.place) }
      },
      'Não foi possível salvar o item do roteiro agora.',
    )
  }

  /** Vai para a lixeira ou volta dela. */
  function setState(
    name: 'trips' | 'tripItems',
    record: Trip | TripItem,
    state: 'active' | 'deleted',
  ): Promise<boolean> {
    return write(
      name,
      record,
      () => ({ state, deletedAt: state === 'deleted' ? new Date().toISOString() : null }),
      'Não foi possível atualizar agora.',
    )
  }

  return {
    trips,
    items,
    error,
    actionError,
    isBusy,
    loaded,
    start,
    stop,
    saveTrip,
    saveItem,
    setState,
  }
})
