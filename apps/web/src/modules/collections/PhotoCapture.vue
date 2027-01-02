<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { isValidBarcode, type Attachment, type Collection } from '@lifeos/contracts'
import {
  cropClipPath,
  CROP_MAX_PERCENT,
  editImage,
  NO_CROP,
  type CropInset,
} from '@/core/attachments/attachment-image'
import { useAttachmentsStore } from '@/core/attachments/attachments.store'
import { readBarcode } from '@/core/catalog/barcode-detector'
import { findDuplicates, suggestDestination } from '@/core/organization/capture.logic'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useSheet } from '@/core/ui/useSheet'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import DuplicateWarning from './DuplicateWarning.vue'

/**
 * Cadastro por foto (ADR-066): a foto sobe ao ser escolhida e gira refazendo o envio. Salvar grava o
 * item; cancelar ou trocar de foto apaga a foto enviada que não foi salva.
 */
const props = defineProps<{
  collections: Collection[]
  /** Coleção aberta: vira o destino, no lugar da sugestão. */
  collection: Collection | null
  workspaceId: string
}>()
const organization = useOrganizationStore()
const attachments = useAttachmentsStore()
const toast = useToastStore()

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
  captureFile.value && !props.collection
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
  get: () =>
    captureChoice.value ??
    props.collection?.id ??
    captureSuggestion.value?.collection.id ??
    lastDestination.value,
  set: (id: string) => (captureChoice.value = id),
})
const captureCollection = computed(
  () => props.collections.find((entry) => entry.id === captureDestination.value) ?? null,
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
      workspaceId: props.workspaceId,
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
  isOpen.value = false
  toast.show({
    text: collection ? `Cadastro salvo em ${collection.name}.` : 'Cadastro salvo sem coleção.',
  })
}

const { open: isOpen, dismiss } = useSheet(() => captureFile.value !== null, {
  title: 'Descartar esta foto?',
  text: 'O cadastro ainda não foi salvo e a foto enviada será apagada.',
})

watch(isOpen, (value) => {
  if (!value) cancelCapture()
})

function open(): void {
  isOpen.value = true
}

onBeforeUnmount(cancelCapture)
defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    title="Cadastrar por foto"
    submit-label="Salvar cadastro"
    wide
    :dirty="captureFile !== null"
    :busy="organization.isBusy"
    :disabled="
      !capturePhoto ||
      captureUploads.some((entry) => entry.status === 'uploading') ||
      !organization.workspaceReady
    "
    :error="captureError"
    @dismiss="dismiss"
    @submit="saveCapture"
  >
    <p class="text-sm text-muted-foreground">
      Escolha ou tire uma foto, gire ou recorte se precisar e escolha o destino. Sem coleção guarda
      o item avulso.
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
            <Button variant="outline" size="sm" @click="rotateCapture(-1)">Girar à esquerda</Button>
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
                entry.status !== 'uploading'
                  ? entry.message
                  : entry.progress === null
                    ? 'Preparando…'
                    : `Enviando ${Math.round(entry.progress)}%`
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
      <div class="grid gap-3 sm:grid-cols-2">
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
            <option v-for="entry in collections" :key="entry.id" :value="entry.id">
              {{ entry.name }}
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
        /></div
    ></template>
  </FormSheet>
</template>
