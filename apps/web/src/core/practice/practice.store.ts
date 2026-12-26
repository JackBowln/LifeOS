import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { z } from 'zod'
import {
  PracticeItemDraftSchema,
  PracticeItemSchema,
  PracticeSessionDraftSchema,
  PracticeSessionSchema,
  practiceItemSearchKey,
  practiceSessionSearchKey,
  type PracticeItem,
  type PracticeItemDraft,
  type PracticeSession,
} from '@lifeos/contracts'
import { controlFieldsFor } from '@/core/organization/organization.logic'
import {
  createOrg,
  deleteOrg,
  subscribeOrg,
  updateOrg,
  type Owner,
} from '@/core/organization/organization.repo'
import { ValidationError } from '@/core/work/work.store'
import { ExpectedError, newRecordId, type Subscription } from '@/core/work/work.repo'

type ItemState = 'active' | 'archived' | 'deleted'

/**
 * Prática de leitura e violão (ADR-051). Itens e sessões ficam em users/{uid}. Toda escrita passa pelo
 * contrato, e a regra "páginas só em leitura" é conferida aqui, porque depende do tipo do item.
 */
export const usePracticeStore = defineStore('practice', () => {
  const items = ref<PracticeItem[]>([])
  const sessions = ref<PracticeSession[]>([])
  const error = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  const ready = ref(false)
  /** Os itens já vieram: antes disso, lista vazia não quer dizer que não há nada. */
  const loaded = ref(false)
  let uid: string | null = null
  let subs: Subscription[] = []

  function reportError(message: string): void {
    error.value = message
  }

  function start(id: string): void {
    if (id === uid) return
    stop()
    uid = id
    ready.value = true
    const owner: Owner = { uid: id }
    subs = [
      subscribeOrg(owner, 'practiceItems', PracticeItemSchema, {
        onData(list) {
          items.value = list
          loaded.value = true
        },
        onError: reportError,
      }),
      subscribeOrg(owner, 'practiceSessions', PracticeSessionSchema, {
        onData(list) {
          sessions.value = list
        },
        onError: reportError,
      }),
    ]
  }

  function stop(): void {
    subs.forEach((unsubscribe) => unsubscribe())
    subs = []
    uid = null
    ready.value = false
    loaded.value = false
    items.value = []
    sessions.value = []
  }

  async function run(action: () => Promise<void>, fallback: string): Promise<boolean> {
    isBusy.value = true
    actionError.value = null
    try {
      await action()
      return true
    } catch (cause) {
      const keepMessage = cause instanceof ValidationError || cause instanceof ExpectedError
      actionError.value = keepMessage ? cause.message : fallback
      return false
    } finally {
      isBusy.value = false
    }
  }

  function currentUid(): string {
    if (!uid) throw new ValidationError('Entre na sua conta para continuar.')
    return uid
  }

  function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
    const result = schema.safeParse(input)
    if (!result.success)
      throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
    return result.data
  }

  function itemFields(draft: PracticeItemDraft): Record<string, unknown> {
    return {
      kind: draft.kind,
      title: draft.title,
      totalPages: draft.totalPages,
      songId: draft.songId,
      notes: draft.notes,
      searchKey: practiceItemSearchKey(draft),
    }
  }

  function createItem(input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parse(PracticeItemDraftSchema, input)
      const by = currentUid()
      const id = newRecordId()
      const now = new Date().toISOString()
      await createOrg({ uid: by }, 'practiceItems', id, {
        ...controlFieldsFor({ ownerId: by }, id, by, now),
        ...itemFields(draft),
      })
    }, 'Não foi possível salvar o item agora.')
  }

  /** O tipo do item não muda depois de criado: sessões antigas dependem dele. */
  function updateItem(item: PracticeItem, input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parse(PracticeItemDraftSchema, input)
      if (draft.kind !== item.kind)
        throw new ValidationError('O tipo do item não muda depois de criado.')
      await updateOrg(
        { uid: currentUid() },
        'practiceItems',
        item.id,
        item.version,
        itemFields(draft),
        currentUid(),
        new Date().toISOString(),
      )
    }, 'Não foi possível salvar o item agora.')
  }

  function setItemState(item: PracticeItem, state: ItemState): Promise<boolean> {
    return run(async () => {
      const now = new Date().toISOString()
      await updateOrg(
        { uid: currentUid() },
        'practiceItems',
        item.id,
        item.version,
        { state, deletedAt: state === 'deleted' ? now : null },
        currentUid(),
        now,
      )
    }, 'Não foi possível atualizar o item agora.')
  }

  /** Registra uma sessão. Páginas só entram em item de leitura. */
  function addSession(input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parse(PracticeSessionDraftSchema, input)
      const item = items.value.find((candidate) => candidate.id === draft.itemId)
      if (!item) throw new ValidationError('Escolha um item de prática.')
      if (item.kind === 'violao' && draft.pages !== null)
        throw new ValidationError('Páginas só se registram em leitura.')
      const by = currentUid()
      const id = newRecordId()
      const now = new Date().toISOString()
      await createOrg({ uid: by }, 'practiceSessions', id, {
        ...controlFieldsFor({ ownerId: by }, id, by, now),
        itemId: draft.itemId,
        date: draft.date,
        minutes: draft.minutes,
        pages: draft.pages,
        note: draft.note,
        searchKey: practiceSessionSearchKey(draft),
      })
    }, 'Não foi possível registrar a sessão agora.')
  }

  /** Sessões são registros de histórico: podem ser apagadas, não editadas. */
  function removeSession(session: PracticeSession): Promise<boolean> {
    return run(
      () => deleteOrg({ uid: currentUid() }, 'practiceSessions', session.id),
      'Não foi possível excluir a sessão agora.',
    )
  }

  function clearActionError(): void {
    actionError.value = null
  }

  function reportActionError(message: string): void {
    actionError.value = message
  }

  return {
    items,
    sessions,
    error,
    actionError,
    isBusy,
    ready,
    loaded,
    start,
    stop,
    createItem,
    updateItem,
    setItemState,
    addSession,
    removeSession,
    clearActionError,
    reportActionError,
  }
})
