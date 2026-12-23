import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  ScheduleDraftSchema,
  ScheduleEntrySchema,
  type ScheduleDraft,
  type ScheduleEntry,
} from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { controlFieldsFor } from '@/core/organization/organization.logic'
import {
  createOrg,
  createOrgBatch,
  deleteOrg,
  subscribeOrg,
  updateOrg,
} from '@/core/organization/organization.repo'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { ValidationError } from '@/core/work/work.store'
import { ExpectedError, newRecordId, type Subscription } from '@/core/work/work.repo'

/**
 * Folgas e dias de trabalho do espaço (ADR-122), em workspaces/{id}/scheduleEntries. Todos os
 * membros leem; cada um só grava os próprios períodos, e as regras garantem isso.
 */
export const useScheduleStore = defineStore('schedule', () => {
  const stored = ref<ScheduleEntry[]>([])
  /** Contas que estão no espaço agora; nulo enquanto não se sabe. */
  const memberUids = ref<string[] | null>(null)
  const error = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  /** Verdadeiro quando a primeira resposta da lista já chegou. */
  const loaded = ref(false)
  let workspaceId: string | null = null
  /** Só períodos que terminam a partir desta data; nulo quando todos foram carregados. */
  let onlyFrom: string | null = null
  let subscription: Subscription | undefined

  /** Quem saiu do espaço deixa de aparecer. */
  const entries = computed(() =>
    stored.value.filter((entry) => memberUids.value?.includes(entry.createdBy) ?? true),
  )

  async function refreshMembers(id: string): Promise<void> {
    try {
      const members = await useSpacesStore().loadMembers(id)
      if (id === workspaceId && members.length > 0)
        memberUids.value = members.map((member) => member.uid)
    } catch {
      // Sem a lista de membros, os períodos continuam visíveis.
    }
  }

  function start(id: string, from: string | null = null): void {
    if (id === workspaceId && (onlyFrom === null || onlyFrom === from)) return
    stop()
    workspaceId = id
    onlyFrom = from
    subscription = subscribeOrg(
      { workspaceId: id },
      'scheduleEntries',
      ScheduleEntrySchema,
      {
        onData(list) {
          stored.value = list
          loaded.value = true
          error.value = null
          void refreshMembers(id)
        },
        onError(message) {
          error.value = message
        },
      },
      from ? { field: 'endDate', from, to: '9999-12-31' } : undefined,
    )
  }

  function stop(): void {
    subscription?.()
    subscription = undefined
    workspaceId = null
    stored.value = []
    memberUids.value = null
    loaded.value = false
    error.value = null
    actionError.value = null
  }

  async function run(
    action: (owner: { workspaceId: string }, by: string) => Promise<unknown>,
    fallback: string,
  ): Promise<boolean> {
    isBusy.value = true
    actionError.value = null
    try {
      const by = useAuthStore().user?.uid
      if (!workspaceId || !by) throw new ValidationError('Entre na sua conta para continuar.')
      await action({ workspaceId }, by)
      return true
    } catch (cause) {
      const keepMessage = cause instanceof ValidationError || cause instanceof ExpectedError
      actionError.value = keepMessage ? cause.message : fallback
      return false
    } finally {
      isBusy.value = false
    }
  }

  function parseDraft(input: unknown): ScheduleDraft {
    const result = ScheduleDraftSchema.safeParse(input)
    if (!result.success)
      throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
    return result.data
  }

  /** Cria quando não há período atual; senão, atualiza com a versão esperada. */
  function save(current: ScheduleEntry | null, input: unknown): Promise<boolean> {
    return run(async (owner, by) => {
      const now = new Date().toISOString()
      const fields = { ...parseDraft(input), searchKey: '' }
      if (current)
        return updateOrg(owner, 'scheduleEntries', current.id, current.version, fields, by, now)
      const id = newRecordId()
      return createOrg(owner, 'scheduleEntries', id, {
        ...controlFieldsFor(owner, id, by, now),
        ...fields,
      })
    }, 'Não foi possível salvar o período agora.')
  }

  /** Grava todos os períodos ou nenhum. */
  function importPeriods(inputs: unknown[]): Promise<boolean> {
    return run(async (owner, by) => {
      const now = new Date().toISOString()
      const records = inputs.map(parseDraft).map((draft) => {
        const id = newRecordId()
        return {
          id,
          data: { ...controlFieldsFor(owner, id, by, now), ...draft, searchKey: '' },
        }
      })
      await createOrgBatch(owner, 'scheduleEntries', records)
    }, 'Não foi possível importar os períodos agora. Nada foi salvo.')
  }

  /** Apaga de vez: é um dado pessoal num espaço de várias pessoas, sem lixeira que os outros vejam. */
  function remove(entry: ScheduleEntry): Promise<boolean> {
    return run(
      (owner) => deleteOrg(owner, 'scheduleEntries', entry.id),
      'Não foi possível apagar o período agora.',
    )
  }

  return { entries, error, actionError, isBusy, loaded, start, stop, save, importPeriods, remove }
})
