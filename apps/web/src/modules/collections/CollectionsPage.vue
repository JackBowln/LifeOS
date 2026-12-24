<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ATTACHMENTS_PER_FIELD_MAX,
  COLLECTION_FIELDS_MAX,
  FIELD_TYPES,
  isValidBarcode,
  normalizeBarcode,
  searchKeyOf,
  type Collection,
  type CollectionField,
  type DiscogsRelease,
  type Attachment,
  type FieldType,
  type Item,
} from '@lifeos/contracts'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useOrganizationData } from '@/core/organization/useOrganizationData'
import { watch } from 'vue'
import { byUpdatedDesc, matchesSearch } from '@/core/organization/organization.logic'
import { useRecordLink } from '@/core/ui/useRecordLink'
import {
  filterItems,
  groupItems,
  isFilterableField,
  isGroupableField,
  isSortableField,
  MAX_SUFFIX,
  sortItems,
  takeGroups,
  type FieldFilters,
  type ItemSort,
} from '@/core/organization/collection-view'
import CollectionItemActions from './CollectionItemActions.vue'
import CollectionStats from './CollectionStats.vue'
import ItemRelations from './ItemRelations.vue'
import { UNFILED_VIEW } from '@/core/organization/organization.logic'
import {
  cropClipPath,
  CROP_MAX_PERCENT,
  editImage,
  NO_CROP,
  type CropInset,
} from '@/core/attachments/attachment-image'
import AttachmentThumb from '@/core/attachments/AttachmentThumb.vue'
import ReaderAttachments from './ReaderAttachments.vue'
import StoragePanel from './StoragePanel.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
  subsectionClass,
} from '@/shared/ui/section.variants'
import CollectionIoPanel from './CollectionIoPanel.vue'
import AttachmentField from './AttachmentField.vue'
import { useAttachmentsStore } from '@/core/attachments/attachments.store'
import BarcodeScanner from './BarcodeScanner.vue'
import DuplicateWarning from './DuplicateWarning.vue'
import DiscogsCredit from './DiscogsCredit.vue'
import DiscogsLookup from './DiscogsLookup.vue'
import { readBarcode } from '@/core/catalog/barcode-detector'
import { findDuplicates, suggestDestination } from '@/core/organization/capture.logic'
import { lookupBook, type CatalogSuggestion } from '@/core/catalog/openlibrary'
import { discValues, suggestionValues } from '@/core/catalog/suggestion-fields'
import { useToastStore } from '@/core/ui/toast.store'

/**
 * Coleções com schema (ADR-041): cada coleção define os campos dos seus itens. Campos só são
 * acrescentados; o schema não remove campo, para não perder valores já guardados.
 */
useOrganizationData()
const organization = useOrganizationStore()
const toast = useToastStore()
const spaces = useSpacesStore()
// Leitor (viewer) vê coleções e itens, mas não cria, edita, move, importa nem envia à lixeira (ADR-073).
const canEdit = computed(() => spaces.activeSpace?.role !== 'viewer')

const TYPE_LABEL: Record<FieldType, string> = {
  text: 'Texto',
  number: 'Número',
  date: 'Data',
  boolean: 'Sim ou não',
  enum: 'Lista de opções',
  url: 'Link',
  barcode: 'Código de barras (EAN ou ISBN)',
  image: 'Imagem',
  file: 'Arquivo',
}

interface FieldDraft {
  label: string
  type: FieldType
  options: string
}

/** Chave estável derivada do rótulo: minúsculas, sem acento, começando por letra. */
function keyFrom(label: string, taken: string[]): string {
  let base = searchKeyOf(label)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  if (!/^[a-z]/.test(base)) base = `campo_${base}`
  base = base.slice(0, 36) || 'campo'
  let key = base
  for (let n = 2; taken.includes(key); n += 1) key = `${base}_${n}`
  return key
}

function optionsOf(text: string): string[] {
  return text
    .split(',')
    .map((option) => option.trim())
    .filter(Boolean)
}

function fieldsFrom(drafts: FieldDraft[]): CollectionField[] {
  const keys: string[] = []
  return drafts
    .filter((draft) => draft.label.trim() !== '')
    .map((draft) => {
      const key = keyFrom(draft.label, keys)
      keys.push(key)
      return {
        key,
        label: draft.label.trim(),
        type: draft.type,
        options: draft.type === 'enum' ? optionsOf(draft.options) : [],
      }
    })
}

// Criar coleção
const name = ref('')
const description = ref('')
const drafts = ref<FieldDraft[]>([{ label: '', type: 'text', options: '' }])
const createFeedback = ref<string | null>(null)
const createError = ref<string | null>(null)

function addDraft(): void {
  drafts.value.push({ label: '', type: 'text', options: '' })
}

function removeDraft(index: number): void {
  drafts.value.splice(index, 1)
}

async function createCollection(): Promise<void> {
  createFeedback.value = null
  createError.value = null
  const ok = await organization.createCollection({
    name: name.value,
    description: description.value,
    fields: fieldsFrom(drafts.value),
  })
  if (ok) {
    createFeedback.value = 'Coleção criada.'
    name.value = ''
    description.value = ''
    drafts.value = [{ label: '', type: 'text', options: '' }]
  } else createError.value = organization.actionError
}

// Coleções e itens
const query = ref('')
const showTrash = ref(false)
const selected = computed<Collection | null>(
  () =>
    organization.collections.find(
      (collection) => collection.id === organization.selectedCollectionId,
    ) ?? null,
)
const orderedCollections = computed(() =>
  byUpdatedDesc(organization.collections.filter((collection) => collection.state === 'active')),
)

// Filtros e ordenação (ADR-064): valem só para a coleção aberta.
const filters = ref<FieldFilters>({})
const sort = ref<ItemSort>({ key: '', dir: 'asc' })
const filterFields = computed(() => selected.value?.fields.filter(isFilterableField) ?? [])
const groupFields = computed(() => selected.value?.fields.filter(isGroupableField) ?? [])
const sortFields = computed(() => selected.value?.fields.filter(isSortableField) ?? [])

// Visão e agrupamento (ADR-065). A visão vale para todas as coleções; o agrupamento, só para a aberta.
const VIEWS = [
  { value: 'tabela', label: 'Tabela' },
  { value: 'lista', label: 'Lista' },
  { value: 'galeria', label: 'Galeria' },
  { value: 'estatisticas', label: 'Estatísticas' },
] as const
type CollectionView = (typeof VIEWS)[number]['value']
const view = ref<CollectionView>('tabela')
const groupKey = ref('')
/** Itens mostrados por vez nas listas. Trocar busca, filtro, ordem, grupo ou coleção volta para o início. */
const PAGE_SIZE = 50
const shown = ref(PAGE_SIZE)
const unfiledShown = ref(PAGE_SIZE)
watch([query, filters, sort, groupKey, showTrash, () => selected.value?.id], () => {
  shown.value = PAGE_SIZE
})
const pagedGroups = computed(() => takeGroups(groups.value, shown.value))
const pagedUnfiled = computed(() => unfiledItems.value.slice(0, unfiledShown.value))

function choose(collection: Collection): void {
  organization.selectCollection(collection.id)
  resetItemForm()
  newFieldFeedback.value = null
  filters.value = {}
  sort.value = { key: '', dir: 'asc' }
  groupKey.value = ''
}

// Sem coleção (ADR-066): itens avulsos, vistos como filtro e não como coleção.
const isUnfiled = computed(() => organization.selectedCollectionId === UNFILED_VIEW)
const unfiledItems = computed(() =>
  organization.selectedItems.filter(
    (item) =>
      item.state === (showTrash.value ? 'deleted' : 'active') &&
      matchesSearch(item.searchKey, query.value),
  ),
)
function chooseUnfiled(): void {
  organization.selectCollection(UNFILED_VIEW)
  resetItemForm()
  newFieldFeedback.value = null
  filters.value = {}
  sort.value = { key: '', dir: 'asc' }
  groupKey.value = ''
}

// Ação global "Cadastrar por foto" (paleta e Hoje) chega com ?foto=1: rola até a área e foca a escolha.
const route = useRoute()
const router = useRouter()
function focusCapture(): void {
  if (route.query.foto === undefined) return
  void nextTick(() => {
    document.getElementById('cadastro-foto')?.scrollIntoView({ block: 'start' })
    document.getElementById('foto-arquivo')?.focus()
  })
  void router.replace({ query: {} })
}
watch(() => route.query.foto, focusCapture, { immediate: true })

// Cadastro por foto (ADR-066): a foto sobe ao ser escolhida e gira refazendo o envio.
// Salvar grava o item; cancelar ou trocar de foto apaga a foto enviada que não foi salva.
const CAPTURE_KEY = 'cadastro-foto'
const captureFile = ref<File | null>(null)
const capturePreview = ref<string | null>(null)
const captureTurns = ref(0)
const captureCrop = ref<CropInset>({ ...NO_CROP })
const CROP_SIDES: { key: keyof CropInset; label: string }[] = [
  { key: 'top', label: 'Cortar de cima' },
  { key: 'bottom', label: 'Cortar de baixo' },
  { key: 'left', label: 'Cortar da esquerda' },
  { key: 'right', label: 'Cortar da direita' },
]
// Sem giro nem recorte, a foto original segue (o envio já regrava sem EXIF).
const captureEdited = computed(
  () => captureTurns.value !== 0 || Object.values(captureCrop.value).some((value) => value > 0),
)
const capturePhoto = ref<Attachment | null>(null)
const captureTitle = ref('')
const captureCode = ref('')
/** Destino escolhido à mão neste cadastro. Nulo enquanto a pessoa não mexe no campo. */
const captureChoice = ref<string | null>(null)
/** Destino do último cadastro: vale quando não há sugestão, para cadastrar vários em seguida. */
const lastDestination = ref('')
const captureDuplicates = computed(() =>
  captureFile.value
    ? findDuplicates(
        {
          code: captureCode.value,
          hashes: capturePhoto.value?.imageHash ? [capturePhoto.value.imageHash] : [],
        },
        organization.spaceItems,
        organization.collections,
      )
    : [],
)
const captureSuggestion = computed(() =>
  captureFile.value
    ? suggestDestination(
        {
          title: captureTitle.value,
          code: captureCode.value,
          duplicates: captureDuplicates.value,
        },
        organization.spaceItems,
        organization.collections,
      )
    : null,
)
const captureDestination = computed({
  get: () => captureChoice.value ?? captureSuggestion.value?.collection.id ?? lastDestination.value,
  set: (id: string) => (captureChoice.value = id),
})
const captureCollection = computed(
  () => orderedCollections.value.find((entry) => entry.id === captureDestination.value) ?? null,
)
const captureCodeField = computed(
  () => captureCollection.value?.fields.find((field) => field.type === 'barcode') ?? null,
)
const captureCodeNote = computed(() => {
  if (!captureCode.value.trim()) return ''
  if (!isValidBarcode(captureCode.value))
    return 'Este código não é um EAN-8, UPC-A ou EAN-13 válido.'
  return captureCodeField.value
    ? ''
    : 'O destino não tem campo de código de barras: o código serve só para conferir duplicatas.'
})
const captureError = ref<string | null>(null)
const captureFeedback = ref<string | null>(null)
let captureSeq = 0
const captureUploads = computed(() =>
  attachments.uploads.filter((entry) => entry.fieldKey === CAPTURE_KEY),
)

function dropCapturePhoto(): void {
  attachments.discardPending(CAPTURE_KEY)
  if (capturePhoto.value) void attachments.discardFile(capturePhoto.value)
  capturePhoto.value = null
}

function releaseCapture(): void {
  if (capturePreview.value) URL.revokeObjectURL(capturePreview.value)
  captureFile.value = null
  capturePreview.value = null
  captureTurns.value = 0
  captureCrop.value = { ...NO_CROP }
  captureTitle.value = ''
  captureCode.value = ''
  captureChoice.value = null
  captureError.value = null
  captureSeq += 1
  attachments.discardPending(CAPTURE_KEY)
}

function cancelCapture(): void {
  dropCapturePhoto()
  releaseCapture()
}

/** Envia a foto com os giros atuais. Envio anterior ainda em curso é cancelado. */
async function sendCapture(): Promise<void> {
  const original = captureFile.value
  if (!original) return
  dropCapturePhoto()
  captureError.value = null
  const seq = ++captureSeq
  try {
    const file = captureEdited.value
      ? new File(
          [await editImage(original, captureTurns.value, captureCrop.value)],
          original.name,
          {
            type: original.type,
          },
        )
      : original
    if (seq !== captureSeq) return
    const message = await attachments.add({
      workspaceId: workspaceId.value,
      fieldKey: CAPTURE_KEY,
      kind: 'image',
      file,
      count: 0,
      withHash: true,
      onDone: (photo) => {
        if (seq === captureSeq) capturePhoto.value = photo
        else void attachments.discardFile(photo)
      },
    })
    if (message) captureError.value = message
  } catch {
    captureError.value = 'Não foi possível girar esta imagem. Tente outra foto.'
  }
}

async function onCapturePicked(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  cancelCapture()
  captureFeedback.value = null
  captureFile.value = file
  capturePreview.value = URL.createObjectURL(file)
  organization.loadSpaceItems()
  void readBarcode(file).then((code) => {
    // Outra foto foi escolhida, ou a pessoa já digitou: a leitura não vale mais.
    if (code && captureFile.value === file && !captureCode.value) captureCode.value = code
  })
  await sendCapture()
}

function rotateCapture(quarterTurns: number): void {
  captureTurns.value = (((captureTurns.value + quarterTurns) % 4) + 4) % 4
  void sendCapture()
}

async function saveCapture(): Promise<void> {
  const photo = capturePhoto.value
  if (!photo) return
  captureError.value = null
  captureFeedback.value = null
  const collection = captureCollection.value
  const code = captureCode.value.trim()
  if (code && !isValidBarcode(code)) {
    captureError.value = 'Corrija ou apague o código de barras antes de salvar.'
    return
  }
  const ok = await organization.createItem(collection, {
    title: captureTitle.value,
    values: code && captureCodeField.value ? { [captureCodeField.value.key]: code } : {},
    photos: [photo],
  })
  if (!ok) {
    captureError.value = organization.actionError
    return
  }
  // Gravado: a foto agora pertence ao item, então não é apagada ao limpar o formulário.
  capturePhoto.value = null
  lastDestination.value = collection?.id ?? ''
  captureFeedback.value = collection
    ? `Cadastro salvo em ${collection.name}.`
    : 'Cadastro salvo sem coleção.'
  releaseCapture()
}

const groups = computed(() =>
  groupItems(visibleItems.value, selected.value?.fields ?? [], groupKey.value),
)

/** Resumo de uma linha da lista: "Campo: valor" dos campos preenchidos. */
function summaryOf(item: Item): string {
  return (selected.value?.fields ?? [])
    .map((field) => {
      const text = textOf(field, item.values[field.key])
      return text === '' ? '' : `${field.label}: ${text}`
    })
    .filter((part) => part !== '')
    .join(' · ')
}

/** Primeira imagem de cada campo Imagem: é o que a galeria mostra. */
function thumbsOf(item: Item): Attachment[] {
  const fromFields = (selected.value?.fields ?? [])
    .filter((field) => field.type === 'image')
    .flatMap((field) => attachmentList(item.values[field.key]).slice(0, 1))
  return [...item.photos.slice(0, 1), ...fromFields]
}

const hasImageField = computed(
  () => selected.value?.fields.some((field) => field.type === 'image') ?? false,
)

const visibleItems = computed(() =>
  sortItems(
    filterItems(
      organization.selectedItems.filter(
        (item) =>
          item.state === (showTrash.value ? 'deleted' : 'active') &&
          matchesSearch(item.searchKey, query.value),
      ),
      selected.value?.fields ?? [],
      filters.value,
    ),
    sort.value,
  ),
)
const editingItem = computed(
  () => organization.selectedItems.find((item) => item.id === editingItemId.value) ?? null,
)
const activeItems = computed(() =>
  organization.selectedItems.filter((item) => item.state === 'active'),
)

const itemTitle = ref('')
const itemValues = ref<Record<string, string>>({})
const editingItemId = ref<string | null>(null)
const itemFeedback = ref<string | null>(null)
const itemError = ref<string | null>(null)

// Imagem e Arquivo (ADR-063): anexos do formulário por campo, os que o item já tem, e os trocados
// ou tirados que só saem do Storage depois de o item ser salvo.
const attachments = useAttachmentsStore()
const itemAttachments = ref<Record<string, Attachment[]>>({})
const storedAttachments = ref<Attachment[]>([])
const droppedAttachments = ref<Attachment[]>([])
// currentWorkspaceId() não é reativo: depender de workspaceReady faz o computed recalcular ao conectar.
const workspaceId = computed(() =>
  organization.workspaceReady ? (organization.currentWorkspaceId() ?? '') : '',
)

function onAttachments(key: string, value: Attachment[]): void {
  itemAttachments.value[key] = value
  // Para conferir se a foto já está em outro item.
  if (value.some((file) => file.imageHash)) organization.loadSpaceItems()
}

function isAttachmentField(field: CollectionField): boolean {
  return field.type === 'image' || field.type === 'file'
}

function attachmentList(value: unknown): Attachment[] {
  return Array.isArray(value) ? (value as Attachment[]) : []
}

/** Apaga do Storage os anexos enviados neste formulário que o item ainda não tem. */
function clearAttachments(): void {
  attachments.discardPending()
  const stored = new Set(storedAttachments.value.map((item) => item.id))
  for (const item of Object.values(itemAttachments.value).flat()) {
    if (!stored.has(item.id)) void attachments.discardFile(item)
  }
  itemAttachments.value = {}
  storedAttachments.value = []
  droppedAttachments.value = []
}

onBeforeUnmount(() => {
  clearAttachments()
  cancelCapture()
})

/** Anexo tirado do campo: um já salvo só sai do Storage depois de salvar o item. */
function onRemoved(attachment: Attachment): void {
  if (storedAttachments.value.some((item) => item.id === attachment.id)) {
    droppedAttachments.value = [...droppedAttachments.value, attachment]
  } else void attachments.discardFile(attachment)
}

// Mover item (ADR-067): a coleção pode ser trocada no formulário de edição. Valores de campos que
// o destino não tem saem do item (o aviso mostra antes). Fotos de campos de Imagem vão para photos.
// Arquivos de campos de Arquivo bloqueiam o movimento, para não perder nada em silêncio.
const editCollectionId = ref('')
const editTarget = computed<Collection | null>(() =>
  editCollectionId.value === ''
    ? null
    : (organization.collections.find((entry) => entry.id === editCollectionId.value) ?? null),
)
const movingFrom = computed(
  () => editingItemId.value !== null && editCollectionId.value !== (selected.value?.id ?? ''),
)

/** O destino tem um campo com a mesma chave e o mesmo tipo: o valor fica. */
function keptIn(field: CollectionField, target: Collection | null): boolean {
  return (target?.fields ?? []).some(
    (entry) => entry.key === field.key && entry.type === field.type,
  )
}

const moveReport = computed(() => {
  const report = {
    lost: [] as string[],
    photos: [] as Attachment[],
    blocked: null as string | null,
  }
  const source = selected.value
  if (!movingFrom.value || !source) return report
  const destination = editTarget.value?.name ?? 'Sem coleção'
  for (const field of source.fields) {
    if (keptIn(field, editTarget.value)) continue
    if (field.type === 'image') report.photos.push(...(itemAttachments.value[field.key] ?? []))
    else if (field.type === 'file') {
      if ((itemAttachments.value[field.key] ?? []).length > 0)
        report.blocked ??= `O campo ${field.label} tem arquivos que não cabem em ${destination}. Remova-os antes de mover.`
    } else if ((itemValues.value[field.key] ?? '') !== '') report.lost.push(field.label)
  }
  const current = organization.selectedItems.find((item) => item.id === editingItemId.value)
  if ((current?.photos.length ?? 0) + report.photos.length > ATTACHMENTS_PER_FIELD_MAX)
    report.blocked ??= 'Mover deixaria o item com mais de 10 fotos. Remova algumas antes.'
  return report
})

function resetItemForm(): void {
  lookup.value = { ...IDLE }
  editingItemId.value = null
  editCollectionId.value = ''
  itemTitle.value = ''
  itemValues.value = {}
  itemSource.value = null
  itemError.value = null
  clearAttachments()
}

/** Valor de tela de um campo: booleanos viram sim/não, anexos viram os nomes, vazio vira texto vazio. */
function textOf(field: CollectionField, value: unknown): string {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value))
    return attachmentList(value)
      .map((item) => item.name)
      .join(', ')
  if (field.type === 'boolean') return value ? 'sim' : 'não'
  return String(value)
}

function openItem(item: Item): void {
  if (!selected.value) return
  clearAttachments()
  editingItemId.value = item.id
  editCollectionId.value = item.collectionId ?? ''
  itemTitle.value = item.title
  const fields = selected.value.fields
  itemValues.value = Object.fromEntries(
    fields
      .filter((field) => !isAttachmentField(field))
      .map((field) => [field.key, textOf(field, item.values[field.key])]),
  )
  itemAttachments.value = Object.fromEntries(
    fields
      .filter(isAttachmentField)
      .map((field) => [field.key, attachmentList(item.values[field.key])]),
  )
  storedAttachments.value = Object.values(itemAttachments.value).flat()
  itemSource.value = item.discogsId
    ? { id: item.discogsId, code: normalizeBarcode(barcodeValue.value) }
    : null
  itemFeedback.value = null
  itemError.value = null
}

async function saveItem(): Promise<void> {
  if (!selected.value) return
  itemFeedback.value = null
  itemError.value = null
  const current = organization.selectedItems.find((item) => item.id === editingItemId.value) ?? null
  const target = current ? editTarget.value : selected.value
  const moving = current !== null && (target?.id ?? null) !== current.collectionId
  if (moving && moveReport.value.blocked) {
    itemError.value = moveReport.value.blocked
    return
  }
  const attachmentValues = Object.fromEntries(
    selected.value.fields
      .filter(isAttachmentField)
      .map((field) => [field.key, itemAttachments.value[field.key] ?? []]),
  )
  const input = { title: itemTitle.value, values: { ...itemValues.value, ...attachmentValues } }
  const ok = current
    ? await organization.updateItem(current, target, {
        ...input,
        ...(itemDiscogsId.value === (current.discogsId ?? null)
          ? {}
          : { discogsId: itemDiscogsId.value }),
        photos: [...current.photos, ...(moving ? moveReport.value.photos : [])],
      })
    : await organization.createItem(target, { ...input, discogsId: itemDiscogsId.value })
  if (ok) {
    itemFeedback.value = moving
      ? `Item movido para ${target?.name ?? 'Sem coleção'}.`
      : current
        ? 'Item salvo.'
        : 'Item adicionado.'
    // Gravado: os anexos do formulário agora pertencem ao item. Os trocados ou tirados saem do Storage.
    storedAttachments.value = Object.values(itemAttachments.value).flat()
    for (const item of droppedAttachments.value) void attachments.discardFile(item)
    resetItemForm()
  } else itemError.value = organization.actionError
}

async function changeItemState(item: Item, state: 'active' | 'deleted'): Promise<void> {
  itemFeedback.value = null
  if (state === 'deleted') {
    const removed = await toast.removeWithUndo(item, {
      store: organization,
      list: () => organization.items,
      remove: () => organization.setItemState(item, 'deleted'),
      restore: (latest) => organization.setItemState(latest, 'active'),
      removed: 'Item enviado para a lixeira.',
      restored: 'Item restaurado.',
    })
    if (removed && editingItemId.value === item.id) resetItemForm()
    return
  }
  const ok = await organization.setItemState(item, state)
  if (ok) {
    itemFeedback.value = 'Item restaurado.'
    if (editingItemId.value === item.id) resetItemForm()
  } else itemError.value = organization.actionError
}

// Catálogo (ADR-044): consulta por ISBN, com confirmação antes de gravar
type LookupState = {
  status: 'idle' | 'loading' | 'found' | 'missing' | 'error' | 'invalid'
  suggestion: CatalogSuggestion | null
  message: string | null
}
const IDLE: LookupState = { status: 'idle', suggestion: null, message: null }
const lookup = ref<LookupState>({ ...IDLE })
const LOOKUP_MESSAGE = {
  invalid: 'Este código não é um EAN-8, UPC-A ou EAN-13 válido.',
  'not-found': 'Não encontramos este código no Open Library. Preencha à mão.',
  network: 'Não foi possível consultar agora. Tente de novo ou preencha à mão.',
} as const

const barcodeField = computed(
  () => selected.value?.fields.find((field) => field.type === 'barcode') ?? null,
)
const barcodeValue = computed(() =>
  barcodeField.value ? (itemValues.value[barcodeField.value.key] ?? '') : '',
)

/** Origem dos dados no Discogs. Trocar o código por outro indica outro disco e tira o aviso. */
const itemSource = ref<{ id: number; code: string } | null>(null)
const itemDiscogsId = computed(() => {
  const code = normalizeBarcode(barcodeValue.value)
  return itemSource.value && (code === '' || code === itemSource.value.code)
    ? itemSource.value.id
    : null
})

// Mudou o código: a sugestão anterior não vale mais.
watch(barcodeValue, (code) => {
  lookup.value = { ...IDLE }
  if (isValidBarcode(code)) organization.loadSpaceItems()
})

/** O próprio item em edição não conta como duplicata dele mesmo. */
const itemDuplicates = computed(() => {
  const added = Object.values(itemAttachments.value)
    .flat()
    .filter((file) => !storedAttachments.value.some((stored) => stored.id === file.id))
  return findDuplicates(
    {
      code: barcodeValue.value,
      hashes: added.flatMap((file) => file.imageHash ?? []),
      exceptId: editingItemId.value,
    },
    organization.spaceItems,
    organization.collections,
  )
})

function onScanned(code: string): void {
  if (barcodeField.value) itemValues.value[barcodeField.value.key] = code
}

async function searchCatalog(): Promise<void> {
  lookup.value = { status: 'loading', suggestion: null, message: null }
  const code = barcodeValue.value
  const result = await lookupBook(code)
  if (code !== barcodeValue.value) return
  if (result.ok) {
    lookup.value = { status: 'found', suggestion: result.suggestion, message: null }
    return
  }
  const status =
    result.reason === 'invalid' ? 'invalid' : result.reason === 'not-found' ? 'missing' : 'error'
  lookup.value = { status, suggestion: null, message: LOOKUP_MESSAGE[result.reason] }
}

/** Aplica a sugestão ao formulário. Não grava: a pessoa confere e clica em Adicionar item. */
function useSuggestion(): void {
  const suggestion = lookup.value.suggestion
  if (!suggestion || !selected.value) return
  itemTitle.value = suggestion.title
  Object.assign(itemValues.value, suggestionValues(selected.value.fields, suggestion))
  itemSource.value = null
  lookup.value = {
    status: 'idle',
    suggestion: null,
    message: 'Sugestão aplicada. Confira os campos e clique em Adicionar item.',
  }
}

/** Disco escolhido no Discogs: preenche o formulário e guarda a origem, sem gravar. */
function useDisc(release: DiscogsRelease): void {
  if (!selected.value) return
  itemTitle.value = release.title
  Object.assign(itemValues.value, discValues(selected.value.fields, release))
  itemSource.value = { id: release.id, code: normalizeBarcode(barcodeValue.value) }
  lookup.value = {
    status: 'idle',
    suggestion: null,
    message: `Dados aplicados. Confira os campos e clique em ${editingItemId.value ? 'Salvar item' : 'Adicionar item'}.`,
  }
}

// Acrescentar campo
const newFieldLabel = ref('')
const newFieldType = ref<FieldType>('text')
const newFieldOptions = ref('')
const newFieldFeedback = ref<string | null>(null)
const newFieldError = ref<string | null>(null)

async function addField(): Promise<void> {
  if (!selected.value) return
  newFieldFeedback.value = null
  newFieldError.value = null
  const key = keyFrom(
    newFieldLabel.value,
    selected.value.fields.map((field) => field.key),
  )
  const ok = await organization.addField(selected.value, {
    key,
    label: newFieldLabel.value,
    type: newFieldType.value,
    options: newFieldType.value === 'enum' ? optionsOf(newFieldOptions.value) : [],
  })
  if (ok) {
    newFieldFeedback.value = 'Campo adicionado. Os itens existentes ficam vazios nele.'
    newFieldLabel.value = ''
    newFieldOptions.value = ''
  } else newFieldError.value = organization.actionError
}

const canAddField = computed(() => (selected.value?.fields.length ?? 0) < COLLECTION_FIELDS_MAX)

// Por último no arquivo: com a lista já carregada, roda na hora e usa o estado declarado acima.
// Vindo da busca (ADR-111): escolhe a coleção e, quando os itens chegam, abre o item.
const linkedItemId = ref<string | null>(null)
const linkError = ref<string | null>(null)
const foundItemId = ref<string | null>(null)
useRecordLink(
  'item',
  () => organization.loaded.collections,
  (id) => {
    linkError.value = null
    showTrash.value = false
    query.value = ''
    const collectionId = route.query.colecao
    const collection = organization.collections.find(
      (entry) => entry.id === collectionId && entry.state === 'active',
    )
    if (collection) choose(collection)
    else if (collectionId === undefined) chooseUnfiled()
    else {
      linkError.value = 'Esse item não está mais neste espaço.'
      return
    }
    linkedItemId.value = id
  },
)
watch([linkedItemId, () => organization.loaded.items], async ([id, ready]) => {
  if (!id || !ready) return
  linkedItemId.value = null
  const item = organization.selectedItems.find((entry) => entry.id === id)
  if (item?.state !== 'active') {
    linkError.value = 'Esse item não está mais neste espaço.'
    return
  }
  let targetId = 'item-titulo'
  if (isUnfiled.value) {
    // Essa visão não tem formulário nem busca: o item fica marcado na lista.
    foundItemId.value = item.id
    const position = unfiledItems.value.findIndex((entry) => entry.id === item.id)
    await nextTick()
    unfiledShown.value = Math.max(unfiledShown.value, position + 1)
    targetId = `avulso-${item.id}`
  } else if (canEdit.value) openItem(item)
  else {
    // Leitor não tem formulário: a lista mostra só o item procurado.
    query.value = item.title
    targetId = 'itens-busca'
  }
  await nextTick()
  const target = document.getElementById(targetId)
  target?.scrollIntoView({ block: 'center' })
  target?.focus()
})
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Coleções"
      description="Inventários com campos próprios: LPs, livros, equipamentos e o que mais você quiser guardar."
    />

    <p v-if="linkError" role="alert" class="text-sm text-destructive">{{ linkError }}</p>
    <p v-if="!canEdit" role="status" class="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
      Você lê este espaço: pode ver coleções e itens. Criar, editar, mover, importar e enviar à
      lixeira fica com quem edita.
    </p>

    <StoragePanel v-if="workspaceId" :workspace-id="workspaceId" :can-edit="canEdit" />

    <section v-if="canEdit" aria-labelledby="cadastro-foto" :class="sectionClass" class="space-y-4">
      <h2 id="cadastro-foto" :class="sectionTitleClass">Cadastrar por foto</h2>
      <p class="text-sm text-muted-foreground">
        Escolha ou tire uma foto, gire ou recorte se precisar e escolha o destino. Sem coleção
        guarda o item avulso.
      </p>
      <div v-if="!captureFile" class="space-y-1">
        <label for="foto-arquivo" class="text-sm font-medium">Foto</label>
        <input
          id="foto-arquivo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          :disabled="!organization.workspaceReady"
          :class="fieldClass"
          @change="onCapturePicked"
        />
      </div>
      <template v-else>
        <div class="flex flex-wrap items-start gap-4">
          <img
            :src="capturePreview ?? undefined"
            alt="Prévia da foto"
            class="max-h-72 max-w-full rounded-md object-contain"
            :style="{
              transform: `rotate(${captureTurns * 90}deg)`,
              clipPath: cropClipPath(captureCrop, captureTurns),
            }"
          />
          <div class="space-y-2">
            <div class="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" @click="rotateCapture(-1)"
                >Girar à esquerda</Button
              >
              <Button variant="outline" size="sm" @click="rotateCapture(1)">Girar à direita</Button>
            </div>
            <div class="grid grid-cols-2 gap-2 text-sm">
              <label v-for="side in CROP_SIDES" :key="side.key" class="space-y-1">
                <span>{{ side.label }}: {{ captureCrop[side.key] }}%</span>
                <input
                  :id="`recorte-${side.key}`"
                  v-model.number="captureCrop[side.key]"
                  type="range"
                  min="0"
                  :max="CROP_MAX_PERCENT"
                  step="1"
                  class="w-full"
                  @change="sendCapture()"
                />
              </label>
            </div>
            <ul v-if="captureUploads.length" class="space-y-1 text-sm">
              <li
                v-for="entry in captureUploads"
                :key="entry.id"
                class="flex flex-wrap items-center gap-2"
              >
                <span>{{
                  entry.status === 'uploading'
                    ? `Enviando ${Math.round(entry.progress)}%`
                    : entry.message
                }}</span>
                <Button
                  v-if="entry.status === 'uploading'"
                  variant="ghost"
                  size="sm"
                  @click="attachments.cancel(entry.id)"
                  >Cancelar envio</Button
                >
                <Button v-else variant="ghost" size="sm" @click="attachments.retry(entry.id)"
                  >Tentar de novo</Button
                >
              </li>
            </ul>
            <p v-else-if="capturePhoto" class="text-sm text-success">Foto enviada.</p>
          </div>
        </div>
        <form class="grid gap-3 sm:grid-cols-2" novalidate @submit.prevent="saveCapture">
          <div class="space-y-1">
            <label for="foto-titulo" class="text-sm font-medium">Título</label>
            <input
              id="foto-titulo"
              v-model="captureTitle"
              type="text"
              maxlength="200"
              :class="fieldClass"
            />
          </div>
          <div class="space-y-1">
            <label for="foto-destino" class="text-sm font-medium">Destino</label>
            <select
              id="foto-destino"
              v-model="captureDestination"
              aria-describedby="foto-destino-motivo"
              :class="fieldClass"
            >
              <option value="">Sem coleção</option>
              <option
                v-for="collection in orderedCollections"
                :key="collection.id"
                :value="collection.id"
              >
                {{ collection.name }}
              </option>
            </select>
            <p id="foto-destino-motivo" role="status" class="text-xs text-muted-foreground">
              <template v-if="captureSuggestion">
                Sugestão: {{ captureSuggestion.collection.name }}, porque
                {{ captureSuggestion.reason }}. Você pode trocar.
              </template>
            </p>
          </div>
          <div class="space-y-1">
            <label for="foto-codigo" class="text-sm font-medium">Código de barras (opcional)</label>
            <input
              id="foto-codigo"
              v-model="captureCode"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              placeholder="Somente números"
              aria-describedby="foto-codigo-nota"
              :class="fieldClass"
            />
            <p id="foto-codigo-nota" class="text-xs text-muted-foreground">
              {{ captureCodeNote || 'Se a foto mostrar o código, o navegador pode preenchê-lo.' }}
            </p>
          </div>
          <p
            v-if="!organization.loaded.spaceItems"
            role="status"
            class="text-sm text-muted-foreground sm:col-span-2"
          >
            {{
              organization.error
                ? 'Não foi possível conferir duplicatas agora.'
                : 'Conferindo duplicatas…'
            }}
          </p>
          <DuplicateWarning
            v-if="!organization.isBusy"
            :duplicates="captureDuplicates"
            class="sm:col-span-2"
          />
          <p v-if="captureError" role="alert" class="text-sm text-destructive sm:col-span-2">
            {{ captureError }}
          </p>
          <div class="flex flex-wrap gap-2 sm:col-span-2">
            <Button
              type="submit"
              :busy="organization.isBusy"
              :disabled="
                !capturePhoto ||
                captureUploads.some((entry) => entry.status === 'uploading') ||
                !organization.workspaceReady
              "
              >Salvar cadastro</Button
            >
            <Button variant="ghost" @click="cancelCapture">Cancelar</Button>
          </div>
        </form>
      </template>
      <p v-if="captureFeedback" role="status" class="text-sm text-success">{{ captureFeedback }}</p>
    </section>

    <section v-if="canEdit" aria-labelledby="nova-colecao" :class="sectionClass" class="space-y-4">
      <h2 id="nova-colecao" :class="sectionTitleClass">Nova coleção</h2>
      <form class="grid gap-3" novalidate @submit.prevent="createCollection">
        <div class="grid gap-3 sm:grid-cols-2">
          <div class="space-y-1">
            <label for="colecao-nome" class="text-sm font-medium">Nome</label>
            <input
              id="colecao-nome"
              v-model="name"
              type="text"
              :class="fieldClass"
              maxlength="200"
              placeholder="Ex.: LPs"
            />
          </div>
          <div class="space-y-1">
            <label for="colecao-descricao" class="text-sm font-medium">Descrição (opcional)</label>
            <input
              id="colecao-descricao"
              v-model="description"
              type="text"
              :class="fieldClass"
              maxlength="2000"
            />
          </div>
        </div>

        <fieldset class="space-y-3">
          <legend class="text-sm font-medium">Campos</legend>
          <div
            v-for="(draft, index) in drafts"
            :key="index"
            class="grid gap-2 rounded-md border border-border p-3 sm:grid-cols-[1fr_9rem_1fr_auto] sm:items-end"
          >
            <div class="space-y-1">
              <label :for="`campo-rotulo-${index}`" class="text-sm font-medium"
                >Nome do campo</label
              >
              <input
                :id="`campo-rotulo-${index}`"
                v-model="draft.label"
                type="text"
                :class="fieldClass"
                maxlength="60"
              />
            </div>
            <div class="space-y-1">
              <label :for="`campo-tipo-${index}`" class="text-sm font-medium">Tipo</label>
              <select :id="`campo-tipo-${index}`" v-model="draft.type" :class="fieldClass">
                <option v-for="option in FIELD_TYPES" :key="option" :value="option">
                  {{ TYPE_LABEL[option] }}
                </option>
              </select>
            </div>
            <div v-if="draft.type === 'enum'" class="space-y-1">
              <label :for="`campo-opcoes-${index}`" class="text-sm font-medium"
                >Opções (separe por vírgula)</label
              >
              <input
                :id="`campo-opcoes-${index}`"
                v-model="draft.options"
                type="text"
                :class="fieldClass"
              />
            </div>
            <div>
              <Button
                variant="ghost"
                size="sm"
                :disabled="drafts.length === 1"
                :aria-label="`Remover campo ${index + 1}`"
                @click="removeDraft(index)"
                >Remover</Button
              >
            </div>
          </div>
          <div>
            <Button
              variant="outline"
              size="sm"
              :disabled="drafts.length >= COLLECTION_FIELDS_MAX"
              @click="addDraft"
              >Adicionar campo</Button
            >
          </div>
        </fieldset>

        <p v-if="createError" role="alert" class="text-sm text-destructive">{{ createError }}</p>
        <p v-if="createFeedback" role="status" class="text-sm text-success">{{ createFeedback }}</p>
        <div>
          <Button type="submit" :busy="organization.isBusy" :disabled="!organization.workspaceReady"
            >Criar coleção</Button
          >
        </div>
      </form>
    </section>

    <section aria-labelledby="suas-colecoes" :class="sectionClass" class="space-y-3">
      <h2 id="suas-colecoes" :class="sectionTitleClass">
        Suas coleções ({{ orderedCollections.length }})
      </h2>
      <p v-if="organization.error" role="alert" class="text-sm text-destructive">
        {{ organization.error }}
      </p>
      <Skeleton v-else-if="!organization.loaded.collections" label="Carregando coleções…" />
      <p v-else-if="orderedCollections.length === 0" :class="emptyClass">
        Nenhuma coleção ainda. Crie a primeira acima.
      </p>
      <div v-else class="flex flex-wrap gap-2">
        <Button
          v-for="collection in orderedCollections"
          :key="collection.id"
          :variant="selected?.id === collection.id ? 'default' : 'outline'"
          size="sm"
          :aria-pressed="selected?.id === collection.id"
          @click="choose(collection)"
        >
          {{ collection.name }}
        </Button>
      </div>
      <div class="flex flex-wrap gap-2">
        <Button
          :variant="isUnfiled ? 'default' : 'outline'"
          size="sm"
          :aria-pressed="isUnfiled"
          @click="chooseUnfiled"
          >Sem coleção</Button
        >
      </div>
    </section>

    <template v-if="selected">
      <section aria-labelledby="itens-colecao" :class="sectionClass" class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="itens-colecao" :class="sectionTitleClass">
            {{ selected.name }}: {{ showTrash ? 'lixeira' : 'itens' }} ({{ visibleItems.length }})
          </h2>
          <Button variant="ghost" size="sm" @click="showTrash = !showTrash">
            {{ showTrash ? 'Ver itens' : 'Ver lixeira' }}
          </Button>
        </div>
        <div class="space-y-1">
          <label for="itens-busca" class="text-sm font-medium">Buscar nesta coleção</label>
          <input
            id="itens-busca"
            v-model="query"
            type="search"
            :class="fieldClass"
            placeholder="Qualquer texto dos campos"
          />
        </div>
        <div class="flex flex-wrap items-end gap-3">
          <div v-for="field in filterFields" :key="field.key" class="space-y-1">
            <label :for="`filtro-${field.key}`" class="text-sm font-medium">{{
              field.label
            }}</label>
            <select
              v-if="isGroupableField(field)"
              :id="`filtro-${field.key}`"
              v-model="filters[field.key]"
              :class="fieldClass"
            >
              <option value="">Todos</option>
              <template v-if="field.type === 'boolean'">
                <option value="sim">Sim</option>
                <option value="não">Não</option>
              </template>
              <option v-for="option in field.options" :key="option" :value="option">
                {{ option }}
              </option>
            </select>
            <div
              v-else-if="field.type === 'number' || field.type === 'date'"
              class="flex flex-wrap gap-2"
            >
              <input
                :id="`filtro-${field.key}`"
                v-model="filters[field.key]"
                :type="field.type === 'number' ? 'number' : 'date'"
                :aria-label="`${field.label}: mínimo`"
                :class="fieldClass"
              />
              <input
                :id="`filtro-${field.key}-max`"
                v-model="filters[field.key + MAX_SUFFIX]"
                :type="field.type === 'number' ? 'number' : 'date'"
                :aria-label="`${field.label}: máximo`"
                :class="fieldClass"
              />
            </div>
            <input
              v-else
              :id="`filtro-${field.key}`"
              v-model="filters[field.key]"
              type="search"
              placeholder="Contém"
              :class="fieldClass"
            />
          </div>
          <div class="space-y-1">
            <label for="itens-ordem" class="text-sm font-medium">Ordenar por</label>
            <select id="itens-ordem" v-model="sort.key" :class="fieldClass">
              <option value="">Ordem padrão</option>
              <option value="title">Título</option>
              <option v-for="field in sortFields" :key="field.key" :value="field.key">
                {{ field.label }}
              </option>
            </select>
          </div>
          <div class="space-y-1">
            <label for="itens-direcao" class="text-sm font-medium">Direção</label>
            <select id="itens-direcao" v-model="sort.dir" :class="fieldClass" :disabled="!sort.key">
              <option value="asc">Crescente</option>
              <option value="desc">Decrescente</option>
            </select>
          </div>
          <div class="space-y-1">
            <span id="colecao-visao" class="text-sm font-medium">Visão</span>
            <div role="group" aria-labelledby="colecao-visao" class="flex flex-wrap gap-1">
              <Button
                v-for="option in VIEWS"
                :key="option.value"
                size="sm"
                :variant="view === option.value ? 'default' : 'outline'"
                :aria-pressed="view === option.value"
                @click="view = option.value"
                >{{ option.label }}</Button
              >
            </div>
          </div>
          <div class="space-y-1">
            <label for="itens-agrupar" class="text-sm font-medium">Agrupar por</label>
            <select id="itens-agrupar" v-model="groupKey" :class="fieldClass">
              <option value="">Sem agrupamento</option>
              <option v-for="field in groupFields" :key="field.key" :value="field.key">
                {{ field.label }}
              </option>
            </select>
          </div>
        </div>

        <div
          v-if="view !== 'estatisticas' && visibleItems.length > shown"
          class="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
        >
          <p>Mostrando {{ shown }} de {{ visibleItems.length }} itens.</p>
          <Button variant="outline" size="sm" @click="shown += PAGE_SIZE">Mostrar mais</Button>
        </div>
        <Skeleton
          v-if="!organization.loaded.items && !organization.error"
          label="Carregando itens…"
        />
        <p v-else-if="visibleItems.length === 0" :class="emptyClass">
          {{
            showTrash
              ? 'A lixeira desta coleção está vazia.'
              : 'Nenhum item ainda. Adicione o primeiro abaixo.'
          }}
        </p>
        <CollectionStats
          v-else-if="view === 'estatisticas'"
          :items="visibleItems"
          :fields="selected.fields"
        />
        <div
          v-else-if="view === 'tabela'"
          tabindex="0"
          role="region"
          aria-label="Tabela de itens"
          class="relative overflow-x-auto"
        >
          <table class="w-full min-w-[32rem] text-left text-sm">
            <caption class="sr-only">
              Itens de
              {{
                selected.name
              }}
            </caption>
            <thead class="bg-muted/50">
              <tr>
                <th scope="col" class="px-3 py-2 font-medium">Título</th>
                <th
                  v-for="field in selected.fields"
                  :key="field.key"
                  scope="col"
                  class="px-3 py-2 font-medium"
                >
                  {{ field.label }}
                </th>
                <th scope="col" class="px-3 py-2"><span class="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody v-for="group in pagedGroups" :key="group.label">
              <tr v-if="groupKey" class="border-t border-border bg-muted/30">
                <th
                  scope="colgroup"
                  :colspan="selected.fields.length + 2"
                  class="px-3 py-2 text-left text-sm font-semibold"
                >
                  {{ group.label }} ({{ group.total }})
                </th>
              </tr>
              <tr
                v-for="item in group.items"
                :key="item.id"
                class="border-t border-border align-top"
              >
                <th scope="row" class="max-w-xs break-words px-3 py-2 font-medium">
                  <p>{{ item.title }}</p>
                  <DiscogsCredit v-if="item.discogsId" :id="item.discogsId" />
                </th>
                <td v-for="field in selected.fields" :key="field.key" class="break-words px-3 py-2">
                  {{ textOf(field, item.values[field.key]) || '—' }}
                </td>
                <td class="whitespace-nowrap px-3 py-2">
                  <CollectionItemActions
                    v-if="canEdit"
                    :item="item"
                    :show-trash="showTrash"
                    :disabled="organization.isBusy || !organization.workspaceReady"
                    @edit="openItem(item)"
                    @trash="changeItemState(item, 'deleted')"
                    @restore="changeItemState(item, 'active')"
                  />
                  <ReaderAttachments v-else :item="item" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-else-if="view === 'lista'" class="space-y-4">
          <section
            v-for="group in pagedGroups"
            :key="group.label"
            class="space-y-2"
            :aria-label="group.label || 'Itens'"
          >
            <h3 v-if="groupKey" class="text-sm font-semibold">
              {{ group.label }} ({{ group.total }})
            </h3>
            <ul :class="ruledListClass">
              <li
                v-for="item in group.items"
                :key="item.id"
                class="flex flex-wrap items-start justify-between gap-2 px-3 py-2"
              >
                <div class="min-w-0">
                  <p class="break-words font-medium">{{ item.title }}</p>
                  <p v-if="summaryOf(item)" class="break-words text-sm text-muted-foreground">
                    {{ summaryOf(item) }}
                  </p>
                  <DiscogsCredit v-if="item.discogsId" :id="item.discogsId" />
                </div>
                <CollectionItemActions
                  v-if="canEdit"
                  :item="item"
                  :show-trash="showTrash"
                  :disabled="organization.isBusy || !organization.workspaceReady"
                  @edit="openItem(item)"
                  @trash="changeItemState(item, 'deleted')"
                  @restore="changeItemState(item, 'active')"
                />
                <ReaderAttachments v-else :item="item" />
              </li>
            </ul>
          </section>
        </div>

        <div v-else class="space-y-4">
          <section
            v-for="group in pagedGroups"
            :key="group.label"
            class="space-y-2"
            :aria-label="group.label || 'Itens'"
          >
            <h3 v-if="groupKey" class="text-sm font-semibold">
              {{ group.label }} ({{ group.total }})
            </h3>
            <ul class="grid gap-x-5 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
              <li v-for="item in group.items" :key="item.id" class="flex min-w-0 flex-col gap-2">
                <template v-if="hasImageField || item.photos.length > 0">
                  <AttachmentThumb
                    v-for="thumb in thumbsOf(item)"
                    :key="thumb.id"
                    :attachment="thumb"
                  />
                  <div
                    v-if="thumbsOf(item).length === 0"
                    class="h-32 rounded-md bg-muted"
                    aria-hidden="true"
                  />
                </template>
                <div class="min-w-0">
                  <p class="break-words font-medium">{{ item.title }}</p>
                  <p v-if="summaryOf(item)" class="break-words text-sm text-muted-foreground">
                    {{ summaryOf(item) }}
                  </p>
                  <DiscogsCredit v-if="item.discogsId" :id="item.discogsId" />
                </div>
                <CollectionItemActions
                  v-if="canEdit"
                  :item="item"
                  :show-trash="showTrash"
                  :disabled="organization.isBusy || !organization.workspaceReady"
                  @edit="openItem(item)"
                  @trash="changeItemState(item, 'deleted')"
                  @restore="changeItemState(item, 'active')"
                />
                <ReaderAttachments v-else :item="item" />
              </li>
            </ul>
          </section>
        </div>

        <section
          v-if="canEdit"
          aria-labelledby="item-formulario"
          :class="subsectionClass"
          class="space-y-4"
        >
          <h3 id="item-formulario" class="text-base font-semibold">
            {{ editingItemId ? 'Editar item' : 'Adicionar item' }}
          </h3>
          <form class="grid gap-3" novalidate @submit.prevent="saveItem">
            <div class="space-y-1">
              <label for="item-titulo" class="text-sm font-medium">Título</label>
              <input
                id="item-titulo"
                v-model="itemTitle"
                type="text"
                :class="fieldClass"
                maxlength="200"
              />
            </div>
            <div v-if="editingItemId" class="space-y-1">
              <label for="item-colecao" class="text-sm font-medium">Coleção</label>
              <select id="item-colecao" v-model="editCollectionId" :class="fieldClass">
                <option value="">Sem coleção</option>
                <option
                  v-for="collection in orderedCollections"
                  :key="collection.id"
                  :value="collection.id"
                >
                  {{ collection.name }}
                </option>
              </select>
              <p v-if="moveReport.lost.length" role="status" class="text-sm text-muted-foreground">
                Ao salvar nesta coleção, estes valores saem do item:
                {{ moveReport.lost.join(', ') }}.
              </p>
              <p v-if="moveReport.blocked" role="alert" class="text-sm text-destructive">
                {{ moveReport.blocked }}
              </p>
            </div>
            <div class="grid gap-3 sm:grid-cols-2">
              <div v-for="field in selected.fields" :key="field.key">
                <AttachmentField
                  v-if="isAttachmentField(field)"
                  :field-key="field.key"
                  :label="field.label"
                  :kind="field.type === 'image' ? 'image' : 'file'"
                  :workspace-id="workspaceId"
                  :model-value="itemAttachments[field.key] ?? []"
                  @update:model-value="(value) => onAttachments(field.key, value)"
                  @removed="onRemoved"
                />
                <template v-else>
                  <label :for="`item-${field.key}`" class="text-sm font-medium">{{
                    field.label
                  }}</label>
                  <select
                    v-if="field.type === 'boolean'"
                    :id="`item-${field.key}`"
                    v-model="itemValues[field.key]"
                    :class="fieldClass"
                  >
                    <option value="">—</option>
                    <option value="sim">Sim</option>
                    <option value="não">Não</option>
                  </select>
                  <select
                    v-else-if="field.type === 'enum'"
                    :id="`item-${field.key}`"
                    v-model="itemValues[field.key]"
                    :class="fieldClass"
                  >
                    <option value="">—</option>
                    <option v-for="option in field.options" :key="option" :value="option">
                      {{ option }}
                    </option>
                  </select>
                  <input
                    v-else-if="field.type === 'date'"
                    :id="`item-${field.key}`"
                    v-model="itemValues[field.key]"
                    type="date"
                    :class="fieldClass"
                  />
                  <input
                    v-else-if="field.type === 'number'"
                    :id="`item-${field.key}`"
                    v-model="itemValues[field.key]"
                    type="text"
                    inputmode="decimal"
                    :class="fieldClass"
                  />
                  <input
                    v-else-if="field.type === 'url'"
                    :id="`item-${field.key}`"
                    v-model="itemValues[field.key]"
                    type="url"
                    inputmode="url"
                    placeholder="https://"
                    :class="fieldClass"
                  />
                  <input
                    v-else-if="field.type === 'barcode'"
                    :id="`item-${field.key}`"
                    v-model="itemValues[field.key]"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    placeholder="Somente números"
                    :class="fieldClass"
                  />
                  <input
                    v-else
                    :id="`item-${field.key}`"
                    v-model="itemValues[field.key]"
                    type="text"
                    :class="fieldClass"
                  />
                </template>
              </div>
            </div>
            <DuplicateWarning v-if="!organization.isBusy" :duplicates="itemDuplicates" />
            <section
              v-if="barcodeField"
              aria-labelledby="catalogo-titulo"
              :class="subsectionClass"
              class="space-y-3"
            >
              <h4 id="catalogo-titulo" class="text-sm font-medium">Buscar no catálogo</h4>
              <BarcodeScanner @detected="onScanned" />
              <div class="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  :disabled="
                    !isValidBarcode(barcodeValue) ||
                    lookup.status === 'loading' ||
                    organization.isBusy
                  "
                  @click="searchCatalog"
                >
                  Buscar no Open Library
                </Button>
                <span
                  v-if="lookup.status === 'loading'"
                  role="status"
                  class="text-sm text-muted-foreground"
                >
                  Consultando…
                </span>
              </div>
              <p
                v-if="lookup.message && lookup.status !== 'idle'"
                role="alert"
                class="text-sm text-muted-foreground"
              >
                {{ lookup.message }}
              </p>
              <section v-if="lookup.suggestion" class="space-y-2" aria-label="Sugestão do catálogo">
                <p class="text-sm">
                  <strong>{{ lookup.suggestion.title }}</strong>
                  <template v-if="lookup.suggestion.authors.length">
                    · {{ lookup.suggestion.authors.join(', ') }}</template
                  >
                  <template v-if="lookup.suggestion.year"> · {{ lookup.suggestion.year }}</template>
                </p>
                <div class="flex flex-wrap gap-2">
                  <Button size="sm" @click="useSuggestion">Usar sugestão</Button>
                  <Button variant="ghost" size="sm" @click="lookup = { ...IDLE }">Descartar</Button>
                </div>
              </section>
              <p
                v-if="lookup.message && lookup.status === 'idle'"
                role="status"
                class="text-sm text-success"
              >
                {{ lookup.message }}
              </p>
              <DiscogsCredit v-if="itemDiscogsId" :id="itemDiscogsId" />
              <p class="text-xs text-muted-foreground">
                Dados do Open Library (openlibrary.org). Só o código é enviado. Confira antes de
                salvar.
              </p>
              <DiscogsLookup
                :barcode="barcodeValue"
                :disabled="organization.isBusy"
                @use="useDisc"
              />
            </section>
            <p v-if="itemError" role="alert" class="text-sm text-destructive">{{ itemError }}</p>
            <p v-if="itemFeedback" role="status" class="text-sm text-success">{{ itemFeedback }}</p>
            <div class="flex flex-wrap gap-2">
              <Button
                type="submit"
                :busy="organization.isBusy"
                :disabled="!organization.workspaceReady"
                >{{ editingItemId ? 'Salvar item' : 'Adicionar item' }}</Button
              >
              <Button
                v-if="editingItemId"
                variant="ghost"
                :disabled="organization.isBusy || !organization.workspaceReady"
                @click="resetItemForm"
                >Cancelar edição</Button
              >
            </div>
          </form>
          <ItemRelations v-if="editingItem" :key="editingItem.id" :item="editingItem" />
        </section>
      </section>

      <CollectionIoPanel :collection="selected" :active-items="activeItems" :can-edit="canEdit" />

      <section
        v-if="canEdit"
        aria-labelledby="campos-colecao"
        :class="sectionClass"
        class="space-y-4"
      >
        <h2 id="campos-colecao" :class="sectionTitleClass">Acrescentar campo</h2>
        <p class="text-xs text-muted-foreground">
          Campos só são acrescentados. Para não perder valores já guardados, não é possível remover
          um campo.
        </p>
        <form
          class="grid gap-3 sm:grid-cols-[1fr_12rem_1fr] sm:items-end"
          novalidate
          @submit.prevent="addField"
        >
          <div class="space-y-1">
            <label for="novo-campo-rotulo" class="text-sm font-medium">Nome do campo</label>
            <input
              id="novo-campo-rotulo"
              v-model="newFieldLabel"
              type="text"
              :class="fieldClass"
              maxlength="60"
            />
          </div>
          <div class="space-y-1">
            <label for="novo-campo-tipo" class="text-sm font-medium">Tipo</label>
            <select id="novo-campo-tipo" v-model="newFieldType" :class="fieldClass">
              <option v-for="option in FIELD_TYPES" :key="option" :value="option">
                {{ TYPE_LABEL[option] }}
              </option>
            </select>
          </div>
          <div v-if="newFieldType === 'enum'" class="space-y-1">
            <label for="novo-campo-opcoes" class="text-sm font-medium"
              >Opções (separe por vírgula)</label
            >
            <input
              id="novo-campo-opcoes"
              v-model="newFieldOptions"
              type="text"
              :class="fieldClass"
            />
          </div>
          <div class="sm:col-span-3">
            <Button
              type="submit"
              variant="outline"
              :busy="organization.isBusy"
              :disabled="!canAddField || !organization.workspaceReady"
              >Acrescentar campo</Button
            >
            <p v-if="!canAddField" class="pt-2 text-xs text-muted-foreground">
              Esta coleção já tem o máximo de {{ COLLECTION_FIELDS_MAX }} campos.
            </p>
          </div>
        </form>
        <p v-if="newFieldError" role="alert" class="text-sm text-destructive">
          {{ newFieldError }}
        </p>
        <p v-if="newFieldFeedback" role="status" class="text-sm text-success">
          {{ newFieldFeedback }}
        </p>
      </section>
    </template>

    <section
      v-else-if="isUnfiled"
      aria-labelledby="sem-colecao-titulo"
      :class="sectionClass"
      class="space-y-4"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="sem-colecao-titulo" :class="sectionTitleClass">
          Sem coleção: {{ showTrash ? 'lixeira' : 'itens' }} ({{ unfiledItems.length }})
        </h2>
        <Button variant="ghost" size="sm" @click="showTrash = !showTrash">
          {{ showTrash ? 'Ver itens' : 'Ver lixeira' }}
        </Button>
      </div>
      <Skeleton
        v-if="!organization.loaded.items && !organization.error"
        label="Carregando itens…"
      />
      <p v-else-if="unfiledItems.length === 0" :class="emptyClass">
        {{
          showTrash ? 'A lixeira está vazia.' : 'Nenhum item sem coleção. Cadastre por foto acima.'
        }}
      </p>
      <ul v-else :class="ruledListClass">
        <li
          v-for="item in pagedUnfiled"
          :id="`avulso-${item.id}`"
          :key="item.id"
          tabindex="-1"
          class="flex flex-wrap items-center justify-between gap-3 px-3 py-2"
          :class="foundItemId === item.id ? 'bg-accent text-accent-foreground' : ''"
        >
          <div class="flex min-w-0 items-center gap-3">
            <div v-for="photo in item.photos.slice(0, 1)" :key="photo.id" class="w-20 shrink-0">
              <AttachmentThumb :attachment="photo" />
            </div>
            <p class="break-words font-medium">{{ item.title }}</p>
          </div>
          <Button
            v-if="canEdit && !showTrash"
            variant="ghost"
            size="sm"
            :aria-label="`Enviar para a lixeira: ${item.title}`"
            :disabled="organization.isBusy || !organization.workspaceReady"
            @click="changeItemState(item, 'deleted')"
            >Lixeira</Button
          >
          <Button
            v-else-if="canEdit"
            variant="outline"
            size="sm"
            :aria-label="`Restaurar ${item.title}`"
            :disabled="organization.isBusy || !organization.workspaceReady"
            @click="changeItemState(item, 'active')"
            >Restaurar</Button
          >
        </li>
      </ul>
      <div
        v-if="unfiledItems.length > unfiledShown"
        class="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"
      >
        <p>Mostrando {{ unfiledShown }} de {{ unfiledItems.length }} itens.</p>
        <Button variant="outline" size="sm" @click="unfiledShown += PAGE_SIZE">Mostrar mais</Button>
      </div>
    </section>
  </div>
</template>
