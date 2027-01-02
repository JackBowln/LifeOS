<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import {
  ATTACHMENTS_PER_FIELD_MAX,
  REMINDER_MAX_DAYS,
  isValidBarcode,
  normalizeBarcode,
  type Attachment,
  type Collection,
  type CollectionField,
  type DiscogsRelease,
  type Item,
  type ItemWarranty,
} from '@lifeos/contracts'
import AttachmentThumb from '@/core/attachments/AttachmentThumb.vue'
import { useAttachmentsStore } from '@/core/attachments/attachments.store'
import { lookupBook, type CatalogSuggestion } from '@/core/catalog/openlibrary'
import { discValues, suggestionValues } from '@/core/catalog/suggestion-fields'
import { findDuplicates } from '@/core/organization/capture.logic'
import RecordLinks from '@/core/links/RecordLinks.vue'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useSheet } from '@/core/ui/useSheet'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { subsectionClass } from '@/shared/ui/section.variants'
import AttachmentField from './AttachmentField.vue'
import BarcodeScanner from './BarcodeScanner.vue'
import DiscogsCredit from './DiscogsCredit.vue'
import DiscogsLookup from './DiscogsLookup.vue'
import DuplicateWarning from './DuplicateWarning.vue'
import ItemRelations from './ItemRelations.vue'
import ReaderAttachments from './ReaderAttachments.vue'
import { attachmentList, isAttachmentField, shownText, textOf } from './collection-fields'
import { dateText } from '@/shared/lib/format'

/**
 * Criar, editar ou consultar um item da coleção aberta (ADR-138). Quem só lê vê os valores e os
 * anexos, sem formulário (ADR-073).
 */
const props = defineProps<{
  collection: Collection
  /** Coleções ativas, para mover o item. */
  collections: Collection[]
  workspaceId: string
  canEdit: boolean
}>()
const organization = useOrganizationStore()
const attachments = useAttachmentsStore()
const toast = useToastStore()

const itemTitle = ref('')
const itemValues = ref<Record<string, string>>({})
const editingItemId = ref<string | null>(null)
const itemError = ref<string | null>(null)
const editingItem = computed(
  () => organization.selectedItems.find((item) => item.id === editingItemId.value) ?? null,
)

// Imagem e Arquivo (ADR-063): anexos do formulário por campo, os que o item já tem, e os trocados
// ou tirados que só saem do Storage depois de o item ser salvo.
const itemAttachments = ref<Record<string, Attachment[]>>({})
const storedAttachments = ref<Attachment[]>([])
const droppedAttachments = ref<Attachment[]>([])
const uploading = computed(() => attachments.uploads.some((entry) => entry.status === 'uploading'))

/** Recibos da garantia entre os anexos do formulário. Campo de coleção não começa por `_`. */
const RECEIPTS = '_recibo'
const hasWarranty = ref(false)
const warrantyUntil = ref('')
const warrantyReminder = ref<string | number>('')

function addWarranty(): void {
  hasWarranty.value = true
  warrantyReminder.value = 30
}

function removeWarranty(): void {
  attachments.discardPending(RECEIPTS)
  itemAttachments.value[RECEIPTS]?.forEach(onRemoved)
  itemAttachments.value[RECEIPTS] = []
  hasWarranty.value = false
  warrantyUntil.value = ''
  warrantyReminder.value = ''
}

function warrantyInput(): ItemWarranty | null {
  if (!hasWarranty.value) return null
  return {
    expiryDate: warrantyUntil.value,
    reminderDays: warrantyReminder.value === '' ? null : Number(warrantyReminder.value),
    receipts: itemAttachments.value[RECEIPTS] ?? [],
  }
}

function onAttachments(key: string, value: Attachment[]): void {
  itemAttachments.value[key] = value
  // Para conferir se a foto já está em outro item.
  if (value.some((file) => file.imageHash)) organization.loadSpaceItems()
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

onBeforeUnmount(clearAttachments)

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
  () => editingItemId.value !== null && editCollectionId.value !== props.collection.id,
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
  if (!movingFrom.value) return report
  const destination = editTarget.value?.name ?? 'Sem coleção'
  for (const field of props.collection.fields) {
    if (keptIn(field, editTarget.value)) continue
    if (field.type === 'image') report.photos.push(...(itemAttachments.value[field.key] ?? []))
    else if (field.type === 'file') {
      if ((itemAttachments.value[field.key] ?? []).length > 0)
        report.blocked ??= `O campo ${field.label} tem arquivos que não cabem em ${destination}. Remova-os antes de mover.`
    } else if ((itemValues.value[field.key] ?? '') !== '') report.lost.push(field.label)
  }
  if ((editingItem.value?.photos.length ?? 0) + report.photos.length > ATTACHMENTS_PER_FIELD_MAX)
    report.blocked ??= 'Mover deixaria o item com mais de 10 fotos. Remova algumas antes.'
  return report
})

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
  () => props.collection.fields.find((field) => field.type === 'barcode') ?? null,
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
  if (!suggestion) return
  itemTitle.value = suggestion.title
  Object.assign(itemValues.value, suggestionValues(props.collection.fields, suggestion))
  itemSource.value = null
  lookup.value = {
    status: 'idle',
    suggestion: null,
    message: `Sugestão aplicada. Confira os campos e toque em ${editingItemId.value ? 'Salvar item' : 'Adicionar item'}.`,
  }
}

/** Disco escolhido no Discogs: preenche o formulário e guarda a origem, sem gravar. */
function useDisc(release: DiscogsRelease): void {
  itemTitle.value = release.title
  Object.assign(itemValues.value, discValues(props.collection.fields, release))
  itemSource.value = { id: release.id, code: normalizeBarcode(barcodeValue.value) }
  lookup.value = {
    status: 'idle',
    suggestion: null,
    message: `Dados aplicados. Confira os campos e toque em ${editingItemId.value ? 'Salvar item' : 'Adicionar item'}.`,
  }
}

// Folha
const snapshot = () =>
  JSON.stringify([
    itemTitle.value,
    itemValues.value,
    editCollectionId.value,
    hasWarranty.value,
    warrantyUntil.value,
    warrantyReminder.value,
    Object.values(itemAttachments.value).map((files) => files.map((file) => file.id)),
  ])
const initial = ref('')
const dirty = computed(() => props.canEdit && snapshot() !== initial.value)
const { open: isOpen, dismiss } = useSheet(() => dirty.value || uploading.value)
// Fechou, salvando ou não: o que foi enviado e o item não tem sai do Storage.
watch(isOpen, (value) => {
  if (!value) clearAttachments()
})

/** Sem item, abre para criar. */
async function open(item: Item | null = null): Promise<void> {
  if (!(await dismiss())) return
  clearAttachments()
  lookup.value = { ...IDLE }
  editingItemId.value = item?.id ?? null
  editCollectionId.value = props.collection.id
  itemTitle.value = item?.title ?? ''
  const { fields } = props.collection
  itemValues.value = Object.fromEntries(
    fields
      .filter((field) => !isAttachmentField(field))
      .map((field) => [field.key, textOf(field, item?.values[field.key])]),
  )
  itemAttachments.value = Object.fromEntries(
    fields
      .filter(isAttachmentField)
      .map((field) => [field.key, attachmentList(item?.values[field.key])]),
  )
  const warranty = item?.warranty
  hasWarranty.value = Boolean(warranty)
  warrantyUntil.value = warranty?.expiryDate ?? ''
  warrantyReminder.value = warranty?.reminderDays ?? ''
  itemAttachments.value[RECEIPTS] = [...(warranty?.receipts ?? [])]
  storedAttachments.value = Object.values(itemAttachments.value).flat()
  itemSource.value = item?.discogsId
    ? { id: item.discogsId, code: normalizeBarcode(barcodeValue.value) }
    : null
  itemError.value = null
  initial.value = snapshot()
  isOpen.value = true
}

async function saveItem(): Promise<void> {
  itemError.value = null
  const current = editingItem.value
  if (editingItemId.value && !current) {
    itemError.value = 'Este item não está mais nesta coleção.'
    return
  }
  const target = current ? editTarget.value : props.collection
  const moving = current !== null && (target?.id ?? null) !== current.collectionId
  if (moving && moveReport.value.blocked) {
    itemError.value = moveReport.value.blocked
    return
  }
  if (hasWarranty.value && warrantyUntil.value === '') {
    itemError.value = 'Informe quando a garantia vence ou remova a garantia.'
    return
  }
  const warranty = warrantyInput()
  const input = {
    title: itemTitle.value,
    values: { ...itemValues.value, ...itemAttachments.value },
    ...(warranty || current?.warranty ? { warranty } : {}),
  }
  const ok = current
    ? await organization.updateItem(current, target, {
        ...input,
        ...(itemDiscogsId.value === (current.discogsId ?? null)
          ? {}
          : { discogsId: itemDiscogsId.value }),
        photos: [...current.photos, ...(moving ? moveReport.value.photos : [])],
      })
    : await organization.createItem(target, { ...input, discogsId: itemDiscogsId.value })
  if (!ok) {
    itemError.value = organization.actionError
    return
  }
  // Gravado: os anexos do formulário agora pertencem ao item. Os trocados ou tirados saem do Storage.
  storedAttachments.value = Object.values(itemAttachments.value).flat()
  for (const item of droppedAttachments.value) void attachments.discardFile(item)
  isOpen.value = false
  toast.show({
    text: moving
      ? `Item movido para ${target?.name ?? 'Sem coleção'}.`
      : current
        ? 'Item salvo.'
        : 'Item adicionado.',
  })
}

const heading = computed(() => {
  if (!props.canEdit) return itemTitle.value
  return editingItemId.value ? 'Editar item' : 'Novo item'
})
const submitLabel = computed(() => {
  if (!props.canEdit) return undefined
  return editingItemId.value ? 'Salvar item' : 'Adicionar item'
})

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    :title="heading"
    :submit-label="submitLabel"
    wide
    :dirty="dirty"
    :busy="canEdit && organization.isBusy"
    :disabled="!organization.workspaceReady || uploading"
    :error="itemError"
    @dismiss="dismiss"
    @submit="saveItem"
  >
    <ul v-if="editingItem?.photos.length" aria-label="Fotos" class="flex flex-wrap gap-2">
      <li v-for="photo in editingItem.photos" :key="photo.id" class="w-32">
        <AttachmentThumb :attachment="photo" />
      </li>
    </ul>
    <template v-if="canEdit">
      <div class="space-y-1">
        <label for="item-titulo" class="text-sm font-medium">Título</label>
        <input
          id="item-titulo"
          v-model="itemTitle"
          type="text"
          autocomplete="off"
          :class="fieldClass"
          maxlength="200"
        />
      </div>
      <div v-if="editingItemId" class="space-y-1">
        <label for="item-colecao" class="text-sm font-medium">Coleção</label>
        <select id="item-colecao" v-model="editCollectionId" :class="fieldClass">
          <option value="">Sem coleção</option>
          <option v-for="entry in collections" :key="entry.id" :value="entry.id">
            {{ entry.name }}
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
        <div v-for="field in collection.fields" :key="field.key">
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
            <label :for="`item-${field.key}`" class="text-sm font-medium">{{ field.label }}</label>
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
      <section
        v-if="hasWarranty"
        aria-labelledby="garantia-titulo"
        :class="subsectionClass"
        class="space-y-3"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 id="garantia-titulo" class="text-sm font-medium">Garantia</h3>
          <Button variant="ghost" size="sm" @click="removeWarranty">Remover garantia</Button>
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label for="garantia-vencimento" class="text-sm font-medium">Garantia até</label>
            <input
              id="garantia-vencimento"
              v-model="warrantyUntil"
              type="date"
              :class="fieldClass"
            />
          </div>
          <div>
            <label for="garantia-aviso" class="text-sm font-medium"
              >Avisar quantos dias antes</label
            >
            <input
              id="garantia-aviso"
              v-model="warrantyReminder"
              type="number"
              inputmode="numeric"
              min="0"
              :max="REMINDER_MAX_DAYS"
              aria-describedby="garantia-aviso-ajuda"
              :class="fieldClass"
            />
            <p id="garantia-aviso-ajuda" class="text-xs text-muted-foreground">
              Aparece em Automações. Deixe vazio para não avisar.
            </p>
          </div>
        </div>
        <AttachmentField
          :field-key="RECEIPTS"
          label="Recibo"
          kind="receipt"
          :workspace-id="workspaceId"
          :model-value="itemAttachments[RECEIPTS] ?? []"
          @update:model-value="(value) => onAttachments(RECEIPTS, value)"
          @removed="onRemoved"
        />
      </section>
      <Button v-else variant="outline" size="sm" @click="addWarranty">Adicionar garantia</Button>
      <DuplicateWarning v-if="!organization.isBusy" :duplicates="itemDuplicates" />
      <section
        v-if="barcodeField"
        aria-labelledby="catalogo-titulo"
        :class="subsectionClass"
        class="space-y-3"
      >
        <h3 id="catalogo-titulo" class="text-sm font-medium">Buscar no catálogo</h3>
        <BarcodeScanner @detected="onScanned" />
        <div class="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            :disabled="
              !isValidBarcode(barcodeValue) || lookup.status === 'loading' || organization.isBusy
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
          Dados do Open Library (openlibrary.org). Só o código é enviado. Confira antes de salvar.
        </p>
        <DiscogsLookup :barcode="barcodeValue" :disabled="organization.isBusy" @use="useDisc" />
      </section>
      <ItemRelations v-if="editingItem" :key="editingItem.id" :item="editingItem" />
    </template>
    <template v-else-if="editingItem">
      <dl class="grid gap-3 text-sm sm:grid-cols-2">
        <div
          v-for="field in collection.fields.filter((entry) => !isAttachmentField(entry))"
          :key="field.key"
        >
          <dt class="text-muted-foreground">{{ field.label }}</dt>
          <dd class="break-words">{{ shownText(field, editingItem.values[field.key]) || '—' }}</dd>
        </div>
        <div v-if="editingItem.warranty">
          <dt class="text-muted-foreground">Garantia até</dt>
          <dd>{{ dateText(editingItem.warranty.expiryDate) }}</dd>
        </div>
      </dl>
      <DiscogsCredit v-if="editingItem.discogsId" :id="editingItem.discogsId" />
      <ReaderAttachments :item="editingItem" />
    </template>
    <RecordLinks
      v-if="editingItem"
      :key="`vinculos-${editingItem.id}`"
      :class="subsectionClass"
      :record="{ kind: 'items', id: editingItem.id }"
      :title="editingItem.title"
      :can-edit="canEdit"
    />
  </FormSheet>
</template>
