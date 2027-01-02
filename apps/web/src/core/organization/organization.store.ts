import { defineStore } from 'pinia'
import { computed, reactive, ref } from 'vue'
import type { z } from 'zod'
import {
  ITEM_RELATIONS_MAX,
  COLLECTION_FIELDS_MAX,
  CollectionDraftSchema,
  CollectionFieldSchema,
  CollectionSchema,
  DocumentDraftSchema,
  DocumentSchema,
  ItemSchema,
  ItemWarrantySchema,
  JournalDraftSchema,
  JournalEntrySchema,
  NoteDraftSchema,
  NoteSchema,
  NoteVersionSchema,
  checkItemValues,
  itemSearchKey,
  noteSearchKey,
  documentSearchKey,
  searchKeyOf,
  type Attachment,
  type Collection,
  type CollectionField,
  type Document,
  type Item,
  type ItemWarranty,
  type JournalEntry,
  type Note,
  type NoteVersion,
} from '@lifeos/contracts'
import { ValidationError } from '@/core/work/work.store'
import { ConflictError, ExpectedError, newRecordId, type Subscription } from '@/core/work/work.repo'
import {
  createOrg,
  createOrgBatch,
  createOrgIfAbsent,
  fetchOrgHistory,
  subscribeOrg,
  updateOrg,
  type OrgName,
  type Owner,
} from './organization.repo'
import type { NoteFields, NoteSaveOutcome } from '@/core/notes/note-draft'
import { rowsToWrite, type DuplicatePolicy, type ImportRow } from './collection-io'
import { byUpdatedDesc, controlFieldsFor, UNFILED_VIEW } from './organization.logic'
import { isRelated } from './relations'

type RecordState = 'active' | 'deleted'

/**
 * Estado da organização pessoal (Fase 4). Notas e coleções seguem o espaço ativo; diário e
 * documentos seguem a conta, porque são privados. Erros de validação chegam em PT-BR.
 */
/** Entrada de item: título, valores dos campos e fotos do cadastro rápido. */
export interface ItemInput {
  title: string
  values: Record<string, unknown>
  photos?: Attachment[]
  /** Só vai quando muda: null tira a origem do item. */
  discogsId?: number | null
  /** Só vai quando muda: null tira a garantia. */
  warranty?: ItemWarranty | null
}

export const useOrganizationStore = defineStore('organization', () => {
  const notes = ref<Note[]>([])
  const collections = ref<Collection[]>([])
  const items = ref<Item[]>([])
  /** Itens de todas as coleções do espaço, para a busca. Só carregam quando alguém busca. */
  const spaceItems = ref<Item[]>([])
  /** Itens com garantia, para a central de avisos. Só carregam lá. */
  const warrantyItems = ref<Item[]>([])
  const journal = ref<JournalEntry[]>([])
  const documents = ref<Document[]>([])
  const selectedCollectionId = ref<string | null>(null)
  const error = ref<string | null>(null)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  const invalidCount = ref(0)
  /** Verdadeiro quando o espaço (notas e coleções) ou a conta (diário e documentos) está conectado. */
  const workspaceReady = ref(false)
  const personalReady = ref(false)
  /** Listas cuja primeira resposta já chegou. Antes disso, lista vazia não quer dizer "nenhum registro". */
  const loaded = reactive({
    notes: false,
    collections: false,
    items: false,
    spaceItems: false,
    journal: false,
    documents: false,
  })

  let workspaceId: string | null = null
  let uid: string | null = null
  let workspaceSubs: Subscription[] = []
  let personalSubs: Subscription[] = []
  let itemsSub: Subscription | null = null
  let spaceItemsSub: Subscription | null = null
  let warrantiesSub: Subscription | null = null

  /** Itens da coleção escolhida. A assinatura pode trazer restos da coleção anterior: filtra aqui. */
  const selectedItems = computed(() => {
    const id = selectedCollectionId.value
    if (id === null) return []
    const target = id === UNFILED_VIEW ? null : id
    return byUpdatedDesc(items.value.filter((item) => item.collectionId === target))
  })

  function countInvalid(invalid: number): void {
    invalidCount.value += invalid
  }

  function reportError(message: string): void {
    error.value = message
  }

  // ---------- Assinaturas ----------

  function startWorkspace(id: string): void {
    if (id === workspaceId) return
    stopWorkspace()
    workspaceId = id
    workspaceReady.value = true
    const owner: Owner = { workspaceId: id }
    workspaceSubs = [
      subscribeOrg(owner, 'notes', NoteSchema, {
        onData(list, invalid) {
          notes.value = list
          loaded.notes = true
          countInvalid(invalid)
        },
        onError: reportError,
      }),
      subscribeOrg(owner, 'collections', CollectionSchema, {
        onData(list, invalid) {
          collections.value = list
          loaded.collections = true
          countInvalid(invalid)
        },
        onError: reportError,
      }),
    ]
  }

  function stopWorkspace(): void {
    workspaceSubs.forEach((stop) => stop())
    workspaceSubs = []
    itemsSub?.()
    itemsSub = null
    spaceItemsSub?.()
    spaceItemsSub = null
    warrantiesSub?.()
    warrantiesSub = null
    workspaceId = null
    workspaceReady.value = false
    notes.value = []
    collections.value = []
    items.value = []
    spaceItems.value = []
    warrantyItems.value = []
    loaded.notes = loaded.collections = loaded.items = loaded.spaceItems = false
    selectedCollectionId.value = null
  }

  function startPersonal(id: string): void {
    if (id === uid) return
    stopPersonal()
    uid = id
    personalReady.value = true
    const owner: Owner = { uid: id }
    personalSubs = [
      subscribeOrg(owner, 'journalEntries', JournalEntrySchema, {
        onData(list, invalid) {
          journal.value = list
          loaded.journal = true
          countInvalid(invalid)
        },
        onError: reportError,
      }),
      subscribeOrg(owner, 'documents', DocumentSchema, {
        onData(list, invalid) {
          documents.value = list
          loaded.documents = true
          countInvalid(invalid)
        },
        onError: reportError,
      }),
    ]
  }

  function stopPersonal(): void {
    personalSubs.forEach((stop) => stop())
    personalSubs = []
    uid = null
    personalReady.value = false
    journal.value = []
    documents.value = []
    loaded.journal = loaded.documents = false
  }

  /** Abre os itens de uma coleção. Sem id, fecha a assinatura de itens. */
  function selectCollection(id: string | null): void {
    itemsSub?.()
    itemsSub = null
    items.value = []
    loaded.items = false
    selectedCollectionId.value = id
    if (!id || !workspaceId) return
    itemsSub = subscribeOrg(
      { workspaceId },
      'items',
      ItemSchema,
      {
        onData(list, invalid) {
          items.value = list
          loaded.items = true
          countInvalid(invalid)
        },
        onError: reportError,
      },
      { field: 'collectionId', value: id === UNFILED_VIEW ? null : id },
    )
  }

  /** Assina os itens do espaço inteiro. Chamar de novo no mesmo espaço não faz nada. */
  function loadSpaceItems(): void {
    if (!workspaceId || spaceItemsSub) return
    spaceItemsSub = subscribeOrg({ workspaceId }, 'items', ItemSchema, {
      onData(list) {
        spaceItems.value = list
        loaded.spaceItems = true
      },
      onError(message) {
        // A assinatura acabou: a próxima busca tenta de novo, e nada fica à vista sem conferir.
        spaceItemsSub = null
        spaceItems.value = []
        loaded.spaceItems = false
        reportError(message)
      },
    })
  }

  /** Assina só os itens com garantia, para não ler o espaço inteiro. */
  function loadWarranties(): void {
    if (!workspaceId || warrantiesSub) return
    warrantiesSub = subscribeOrg(
      { workspaceId },
      'items',
      ItemSchema,
      {
        onData(list) {
          warrantyItems.value = list
        },
        onError(message) {
          warrantiesSub = null
          warrantyItems.value = []
          reportError(message)
        },
      },
      { field: 'warranty.expiryDate', from: '0000-01-01', to: '9999-12-31' },
    )
  }

  // ---------- Escrita ----------

  async function run(action: () => Promise<unknown>, fallback: string): Promise<boolean> {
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

  function workspaceOwner(): Owner {
    if (!workspaceId || !uid) throw new ValidationError('Escolha um espaço para continuar.')
    return { workspaceId }
  }

  function personalOwner(): Owner {
    if (!uid) throw new ValidationError('Entre na sua conta para continuar.')
    return { uid }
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

  /** Campos de controle de um registro novo. Autoria vem do usuário autenticado. */
  function controlFields(
    owner: Owner,
    id: string,
    by: string,
    now: string,
  ): Record<string, unknown> {
    const scope =
      'workspaceId' in owner ? { workspaceId: owner.workspaceId } : { ownerId: owner.uid }
    return controlFieldsFor(scope, id, by, now)
  }

  async function setState(
    owner: Owner,
    name: OrgName,
    record: { id: string; version: number },
    state: RecordState,
  ): Promise<void> {
    const now = new Date().toISOString()
    await updateOrg(
      owner,
      name,
      record.id,
      record.version,
      { state, deletedAt: state === 'deleted' ? now : null },
      currentUid(),
      now,
    )
  }

  // Notas

  /**
   * Grava um rascunho de nota (ver core/notes/note-draft). Não lança: devolve o resultado para a tela
   * decidir. Criação usa o identificador já escolhido e não sobrescreve um registro existente.
   */
  async function saveNoteDraft(draft: {
    id: string
    version: number | null
    fields: NoteFields
    /** Guarda a versão atual no histórico mesmo dentro da janela, como ao restaurar outra. */
    keepCurrent?: boolean
  }): Promise<NoteSaveOutcome> {
    try {
      const owner = workspaceOwner()
      const by = currentUid()
      const parsed = parse(NoteDraftSchema, draft.fields)
      const now = new Date().toISOString()
      const changes = {
        title: parsed.title,
        body: parsed.body,
        tags: parsed.tags,
        searchKey: noteSearchKey(parsed),
      }
      if (draft.version === null) {
        await createOrgIfAbsent(owner, 'notes', draft.id, {
          ...controlFields(owner, draft.id, by, now),
          ...changes,
        })
        return { kind: 'saved', id: draft.id, version: 0 }
      }
      const current = notes.value.find((note) => note.id === draft.id)
      if (current && current.state !== 'active') return { kind: 'trashed' }
      const version = await updateOrg(
        owner,
        'notes',
        draft.id,
        draft.version,
        changes,
        by,
        now,
        draft.keepCurrent ? 'always' : 'rule',
      )
      return { kind: 'saved', id: draft.id, version }
    } catch (cause) {
      return cause instanceof ConflictError ? { kind: 'conflict' } : { kind: 'failed' }
    }
  }

  /** Versões anteriores da nota; nulo quando não foi possível carregar. */
  async function loadNoteHistory(id: string): Promise<NoteVersion[] | null> {
    try {
      const raw = await fetchOrgHistory(workspaceOwner(), 'notes', id)
      return raw.flatMap((entry) => {
        const parsed = NoteVersionSchema.safeParse(entry)
        return parsed.success ? [parsed.data] : []
      })
    } catch {
      return null
    }
  }

  /** Espaço ativo, usado na chave da cópia de recuperação. Não é reativo: leia junto de workspaceReady. */
  function currentWorkspaceId(): string | null {
    return workspaceId
  }

  function setNoteState(note: Note, state: RecordState): Promise<boolean> {
    return run(
      () => setState(workspaceOwner(), 'notes', note, state),
      'Não foi possível atualizar a nota agora.',
    )
  }

  // Diário

  function createJournal(input: unknown): Promise<boolean> {
    return run(async () => {
      const owner = personalOwner()
      const draft = parse(JournalDraftSchema, input)
      const id = newRecordId()
      await createOrg(owner, 'journalEntries', id, {
        ...controlFields(owner, id, currentUid(), new Date().toISOString()),
        date: draft.date,
        body: draft.body,
        searchKey: searchKeyOf(draft.body),
      })
    }, 'Não foi possível salvar a entrada agora.')
  }

  function updateJournal(entry: JournalEntry, input: unknown): Promise<boolean> {
    return run(async () => {
      const draft = parse(JournalDraftSchema, input)
      await updateOrg(
        personalOwner(),
        'journalEntries',
        entry.id,
        entry.version,
        { date: draft.date, body: draft.body, searchKey: searchKeyOf(draft.body) },
        currentUid(),
        new Date().toISOString(),
      )
    }, 'Não foi possível salvar a entrada agora.')
  }

  function setJournalState(entry: JournalEntry, state: RecordState): Promise<boolean> {
    return run(
      () => setState(personalOwner(), 'journalEntries', entry, state),
      'Não foi possível atualizar a entrada agora.',
    )
  }

  // Documentos

  function documentFields(input: unknown) {
    const draft = parse(DocumentDraftSchema, input)
    return {
      title: draft.title,
      category: draft.category,
      issueDate: draft.issueDate,
      expiryDate: draft.expiryDate,
      reminderDays: draft.reminderDays,
      holder: draft.holder,
      notes: draft.notes,
      searchKey: documentSearchKey(draft),
    }
  }

  function createDocument(input: unknown): Promise<boolean> {
    return run(async () => {
      const owner = personalOwner()
      const fields = documentFields(input)
      const id = newRecordId()
      await createOrg(owner, 'documents', id, {
        ...controlFields(owner, id, currentUid(), new Date().toISOString()),
        ...fields,
      })
    }, 'Não foi possível salvar o documento agora.')
  }

  function updateDocument(document: Document, input: unknown): Promise<boolean> {
    return run(
      () =>
        updateOrg(
          personalOwner(),
          'documents',
          document.id,
          document.version,
          documentFields(input),
          currentUid(),
          new Date().toISOString(),
        ),
      'Não foi possível salvar o documento agora.',
    )
  }

  function setDocumentState(document: Document, state: RecordState): Promise<boolean> {
    return run(
      () => setState(personalOwner(), 'documents', document, state),
      'Não foi possível atualizar o documento agora.',
    )
  }

  // Coleções e campos

  function createCollection(input: unknown): Promise<boolean> {
    return run(async () => {
      const owner = workspaceOwner()
      const draft = parse(CollectionDraftSchema, input)
      const id = newRecordId()
      await createOrg(owner, 'collections', id, {
        ...controlFields(owner, id, currentUid(), new Date().toISOString()),
        name: draft.name,
        description: draft.description,
        fields: draft.fields,
        searchKey: searchKeyOf(draft.name, draft.description),
      })
    }, 'Não foi possível criar a coleção agora.')
  }

  /** Acrescenta um campo ao schema. Remover campo não é suportado: itens já guardam os valores. */
  function addField(collection: Collection, input: unknown): Promise<boolean> {
    return run(async () => {
      const field = parse(CollectionFieldSchema, input)
      if (collection.fields.length >= COLLECTION_FIELDS_MAX)
        throw new ValidationError(`Use até ${COLLECTION_FIELDS_MAX} campos por coleção`)
      if (collection.fields.some((existing) => existing.key === field.key))
        throw new ValidationError(`Já existe um campo com a chave ${field.key}`)
      await updateOrg(
        workspaceOwner(),
        'collections',
        collection.id,
        collection.version,
        { fields: [...collection.fields, field] },
        currentUid(),
        new Date().toISOString(),
      )
    }, 'Não foi possível adicionar o campo agora.')
  }

  // Itens

  /** Confere título e valores contra o schema da coleção. Erro aponta o campo, em PT-BR. */
  function itemPayload(fields: CollectionField[], input: ItemInput) {
    const title = input.title.trim()
    if (title === '') throw new ValidationError('Informe um título')
    if (title.length > 200) throw new ValidationError('Use até 200 caracteres no título')
    const check = checkItemValues(fields, input.values)
    const [firstField, firstMessage] = Object.entries(check.errors)[0] ?? []
    if (firstField && firstMessage) {
      const label = fields.find((field) => field.key === firstField)?.label ?? firstField
      throw new ValidationError(`${label}: ${firstMessage}`)
    }
    return { title, values: check.values, searchKey: itemSearchKey(title, check.values) }
  }

  /** Sem coleção (null) cria item avulso: só título e fotos. */
  function createItem(collection: Collection | null, input: ItemInput): Promise<boolean> {
    return run(async () => {
      const owner = workspaceOwner()
      const payload = itemPayload(collection?.fields ?? [], input)
      const id = newRecordId()
      await createOrg(owner, 'items', id, {
        ...controlFields(owner, id, currentUid(), new Date().toISOString()),
        collectionId: collection?.id ?? null,
        photos: input.photos ?? [],
        ...(input.discogsId ? { discogsId: input.discogsId } : {}),
        ...(input.warranty ? { warranty: parse(ItemWarrantySchema, input.warranty) } : {}),
        ...payload,
      })
    }, 'Não foi possível salvar o item agora.')
  }

  function updateItem(
    item: Item,
    collection: Collection | null,
    input: ItemInput,
  ): Promise<boolean> {
    return run(
      () =>
        updateOrg(
          workspaceOwner(),
          'items',
          item.id,
          item.version,
          {
            ...itemPayload(collection?.fields ?? [], input),
            collectionId: collection?.id ?? null,
            ...(input.photos ? { photos: input.photos } : {}),
            ...(input.discogsId === undefined ? {} : { discogsId: input.discogsId }),
            ...(input.warranty === undefined
              ? {}
              : { warranty: input.warranty && parse(ItemWarrantySchema, input.warranty) }),
          },
          currentUid(),
          new Date().toISOString(),
        ),
      'Não foi possível salvar o item agora.',
    )
  }

  /** Liga dois itens do espaço. A ligação é gravada só no primeiro (ADR-115). */
  function relateItems(item: Item, other: Item): Promise<boolean> {
    return run(async () => {
      if (item.id === other.id || isRelated(item, other)) return
      const relatedIds = [...(item.relatedIds ?? []), other.id]
      if (relatedIds.length > ITEM_RELATIONS_MAX)
        throw new ValidationError(`Um item aceita até ${ITEM_RELATIONS_MAX} relacionados`)
      await patchItem(item, { relatedIds })
    }, 'Não foi possível relacionar os itens agora.')
  }

  /** Desfaz a ligação no item em que ela está gravada (ou nos dois, se foi feita dos dois lados). */
  function unrelateItems(item: Item, other: Item): Promise<boolean> {
    return run(async () => {
      for (const [holder, target] of [
        [item, other],
        [other, item],
      ] as const) {
        if (!holder.relatedIds?.includes(target.id)) continue
        await patchItem(holder, {
          relatedIds: holder.relatedIds.filter((id) => id !== target.id),
        })
      }
    }, 'Não foi possível desfazer a relação agora.')
  }

  function patchItem(item: Item, changes: Pick<Item, 'relatedIds'>) {
    return updateOrg(
      workspaceOwner(),
      'items',
      item.id,
      item.version,
      changes,
      currentUid(),
      new Date().toISOString(),
    )
  }

  function setItemState(item: Item, state: RecordState): Promise<boolean> {
    return run(
      () => setState(workspaceOwner(), 'items', item, state),
      'Não foi possível atualizar o item agora.',
    )
  }

  /**
   * Grava as linhas de uma importação num único lote. Se alguma linha tem erro, nada é gravado.
   * A política de duplicidade decide quais linhas repetidas entram.
   */
  function importItems(
    collection: Collection,
    rows: ImportRow[],
    policy: DuplicatePolicy,
  ): Promise<boolean> {
    return run(async () => {
      const owner = workspaceOwner()
      const by = currentUid()
      if (rows.some((row) => row.errors.length > 0))
        throw new ValidationError('Corrija as linhas com erro antes de importar.')
      const toWrite = rowsToWrite({ rows, unmatched: [], fatal: null }, policy)
      if (toWrite.length === 0) throw new ValidationError('Nenhuma linha para importar.')
      const now = new Date().toISOString()
      await createOrgBatch(
        owner,
        'items',
        toWrite.map((row) => {
          const id = newRecordId()
          return {
            id,
            data: {
              ...controlFields(owner, id, by, now),
              collectionId: collection.id,
              title: row.title,
              values: row.values,
              searchKey: itemSearchKey(row.title, row.values),
            },
          }
        }),
      )
    }, 'Não foi possível importar agora. Nada foi gravado.')
  }

  /** Mostra quantas linhas de um arquivo seriam gravadas, sem gravar. */
  function countToWrite(rows: ImportRow[], policy: DuplicatePolicy): number {
    return rowsToWrite({ rows, unmatched: [], fatal: null }, policy).length
  }

  function clearActionError(): void {
    actionError.value = null
  }

  return {
    notes,
    collections,
    items,
    spaceItems,
    warrantyItems,
    selectedItems,
    selectedCollectionId,
    journal,
    documents,
    error,
    actionError,
    isBusy,
    invalidCount,
    workspaceReady,
    personalReady,
    loaded,
    startWorkspace,
    stopWorkspace,
    startPersonal,
    stopPersonal,
    selectCollection,
    loadSpaceItems,
    loadWarranties,
    saveNoteDraft,
    loadNoteHistory,
    currentWorkspaceId,
    setNoteState,
    createJournal,
    updateJournal,
    setJournalState,
    createDocument,
    updateDocument,
    setDocumentState,
    createCollection,
    addField,
    createItem,
    updateItem,
    relateItems,
    unrelateItems,
    setItemState,
    importItems,
    countToWrite,
    clearActionError,
  }
})
