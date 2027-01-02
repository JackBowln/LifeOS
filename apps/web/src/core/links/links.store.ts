import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  DocumentLinkSchema,
  RecordLinkSchema,
  linkPair,
  type DocumentLink,
  type LinkEnd,
  type RecordLink,
} from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { controlFieldsFor } from '@/core/organization/organization.logic'
import { createOrgIfAbsent, deleteOrg, subscribeOrg } from '@/core/organization/organization.repo'
import { ExpectedError, type Subscription } from '@/core/work/work.repo'
import { ValidationError } from '@/core/work/work.store'

const hasDocument = (...ends: LinkEnd[]) => ends.some(({ kind }) => kind === 'documents')

/**
 * Vínculos do espaço (ADR-141), em workspaces/{id}/recordLinks, e os de documentos da própria pessoa
 * (ADR-178), em users/{uid}/documentLinks.
 */
export const useLinksStore = defineStore('links', () => {
  const links = ref<RecordLink[]>([])
  /** De todos os espaços: a tela mostra os do espaço ativo. */
  const documentLinks = ref<DocumentLink[]>([])
  const error = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  /** Verdadeiro quando a primeira lista já chegou. */
  const spaceLoaded = ref(false)
  const documentsLoaded = ref(false)
  const loaded = computed(() => spaceLoaded.value && documentsLoaded.value)
  let workspaceId: string | null = null
  let ownerId: string | null = null
  let subscriptions: Subscription[] = []

  function start(id: string, uid: string): void {
    if (id === workspaceId && uid === ownerId) return
    stop()
    workspaceId = id
    ownerId = uid
    const onError = (message: string) => (error.value = message)
    subscriptions = [
      subscribeOrg({ workspaceId: id }, 'recordLinks', RecordLinkSchema, {
        onData(list) {
          links.value = list
          spaceLoaded.value = true
        },
        onError,
      }),
      subscribeOrg({ uid }, 'documentLinks', DocumentLinkSchema, {
        onData(list) {
          documentLinks.value = list
          documentsLoaded.value = true
        },
        onError,
      }),
    ]
  }

  function stop(): void {
    subscriptions.forEach((unsubscribe) => unsubscribe())
    subscriptions = []
    workspaceId = ownerId = null
    links.value = []
    documentLinks.value = []
    spaceLoaded.value = documentsLoaded.value = false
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
      const now = new Date().toISOString()
      const pair = {
        searchKey: '',
        a: { kind: a.kind, id: a.id },
        b: { kind: b.kind, id: b.id },
      }
      return hasDocument(a, b)
        ? createOrgIfAbsent({ uid }, 'documentLinks', id, {
            ...controlFieldsFor({ ownerId: uid }, id, uid, now),
            ...owner,
            ...pair,
          })
        : createOrgIfAbsent(owner, 'recordLinks', id, {
            ...controlFieldsFor(owner, id, uid, now),
            ...pair,
          })
    })
  }

  /** Só o vínculo é apagado; os dois registros ficam como estão. */
  function unlink(one: LinkEnd, other: LinkEnd): Promise<boolean> {
    const { id } = linkPair(one, other)
    return run((owner, uid) =>
      hasDocument(one, other)
        ? deleteOrg({ uid }, 'documentLinks', id)
        : deleteOrg(owner, 'recordLinks', id),
    )
  }

  return { links, documentLinks, error, actionError, isBusy, loaded, start, stop, link, unlink }
})
