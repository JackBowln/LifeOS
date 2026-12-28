import { defineStore } from 'pinia'
import { ref } from 'vue'
import { RecordLinkSchema, linkPair, type LinkEnd, type RecordLink } from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { controlFieldsFor } from '@/core/organization/organization.logic'
import { createOrgIfAbsent, deleteOrg, subscribeOrg } from '@/core/organization/organization.repo'
import { ExpectedError, type Subscription } from '@/core/work/work.repo'
import { ValidationError } from '@/core/work/work.store'

/** Vínculos do espaço (ADR-141), em workspaces/{id}/recordLinks. */
export const useLinksStore = defineStore('links', () => {
  const links = ref<RecordLink[]>([])
  const error = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  /** Verdadeiro quando a primeira lista já chegou. */
  const loaded = ref(false)
  let workspaceId: string | null = null
  let subscription: Subscription | undefined

  function start(id: string): void {
    if (id === workspaceId) return
    stop()
    workspaceId = id
    subscription = subscribeOrg({ workspaceId: id }, 'recordLinks', RecordLinkSchema, {
      onData(list) {
        links.value = list
        loaded.value = true
        error.value = null
      },
      onError(message) {
        error.value = message
      },
    })
  }

  function stop(): void {
    subscription?.()
    subscription = undefined
    workspaceId = null
    links.value = []
    loaded.value = false
    error.value = null
    actionError.value = null
  }

  async function run(
    action: (owner: { workspaceId: string }, uid: string) => Promise<void>,
  ): Promise<boolean> {
    isBusy.value = true
    actionError.value = null
    try {
      const uid = useAuthStore().user?.uid
      if (!workspaceId || !uid) throw new ValidationError('Entre na sua conta para continuar.')
      await action({ workspaceId }, uid)
      return true
    } catch (cause) {
      actionError.value =
        cause instanceof ValidationError || cause instanceof ExpectedError
          ? cause.message
          : 'Não foi possível atualizar o vínculo agora.'
      return false
    } finally {
      isBusy.value = false
    }
  }

  function link(one: LinkEnd, other: LinkEnd): Promise<boolean> {
    return run((owner, uid) => {
      const { id, a, b } = linkPair(one, other)
      return createOrgIfAbsent(owner, 'recordLinks', id, {
        ...controlFieldsFor(owner, id, uid, new Date().toISOString()),
        searchKey: '',
        a: { kind: a.kind, id: a.id },
        b: { kind: b.kind, id: b.id },
      })
    })
  }

  /** Só o vínculo é apagado; os dois registros ficam como estão. */
  function unlink(one: LinkEnd, other: LinkEnd): Promise<boolean> {
    return run((owner) => deleteOrg(owner, 'recordLinks', linkPair(one, other).id))
  }

  return { links, error, actionError, isBusy, loaded, start, stop, link, unlink }
})
