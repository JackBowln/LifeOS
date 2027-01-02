<script setup lang="ts">
import { computed, ref } from 'vue'
import { ATTACHMENTS_PER_FIELD_MAX, acceptedContentTypes, type Attachment } from '@lifeos/contracts'
import { useAttachmentsStore } from '@/core/attachments/attachments.store'
import { openAttachment } from '@/core/attachments/attachments.repo'
import type { AttachmentKind } from '@/core/attachments/attachment-files'
import Button from '@/shared/ui/Button.vue'
import { ruledListClass } from '@/shared/ui/section.variants'
import PdfViewer from './PdfViewer.vue'

/**
 * Campo Imagem ou Arquivo do formulário de item (ADR-063). Vários anexos por campo; envio com
 * progresso, cancelar e tentar de novo. Quem guarda a lista é o formulário (v-model).
 */
const props = defineProps<{
  fieldKey: string
  label: string
  kind: AttachmentKind
  workspaceId: string
  modelValue: Attachment[]
}>()
const emit = defineEmits<{
  'update:modelValue': [value: Attachment[]]
  removed: [attachment: Attachment]
}>()

const uploads = useAttachmentsStore()
const picker = ref<HTMLInputElement | null>(null)
const error = ref<string | null>(null)
/** Anexo que a próxima escolha substitui. Nulo para adicionar. */
const replacingId = ref<string | null>(null)
/** PDF aberto no leitor. Nulo quando nenhum está aberto. */
const reading = ref<string | null>(null)

const ACCEPT = {
  image: acceptedContentTypes('image').join(','),
  file: acceptedContentTypes('file').join(','),
  receipt: acceptedContentTypes('receipt').join(','),
} as const

const mine = computed(() => uploads.uploads.filter((entry) => entry.fieldKey === props.fieldKey))
const inFlight = computed(() => mine.value.filter((entry) => entry.status === 'uploading').length)
const full = computed(() => props.modelValue.length + inFlight.value >= ATTACHMENTS_PER_FIELD_MAX)

function sizeText(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function finish(attachment: Attachment, replacing: string | null): void {
  if (replacing === null) {
    emit('update:modelValue', [...props.modelValue, attachment])
    return
  }
  const old = props.modelValue.find((item) => item.id === replacing)
  emit(
    'update:modelValue',
    props.modelValue.map((item) => (item.id === replacing ? attachment : item)),
  )
  if (old) emit('removed', old)
}

async function onPick(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const chosen = Array.from(input.files ?? [])
  input.value = ''
  error.value = null
  const replacing = replacingId.value
  replacingId.value = null
  // Substituir troca um arquivo por outro: só o primeiro escolhido vale.
  const files = replacing === null ? chosen : chosen.slice(0, 1)
  for (const file of files) {
    const message = await uploads.add({
      workspaceId: props.workspaceId,
      fieldKey: props.fieldKey,
      kind: props.kind,
      file,
      count: props.modelValue.length + inFlight.value,
      withHash: true,
      onDone: (attachment) => finish(attachment, replacing),
    })
    if (message) {
      error.value = message
      break
    }
  }
}

function addFile(): void {
  replacingId.value = null
  picker.value?.click()
}

function startReplace(attachment: Attachment): void {
  replacingId.value = attachment.id
  picker.value?.click()
}

function remove(attachment: Attachment): void {
  emit(
    'update:modelValue',
    props.modelValue.filter((item) => item.id !== attachment.id),
  )
  emit('removed', attachment)
}

/** Ver e baixar: falha vira mensagem no campo. */
async function open(attachment: Attachment, mode: 'view' | 'download'): Promise<void> {
  error.value = null
  try {
    await openAttachment(attachment, mode)
  } catch {
    error.value = `Não foi possível abrir "${attachment.name}" agora. Tente de novo.`
  }
}
</script>

<template>
  <div class="space-y-2" role="group" :aria-label="label">
    <p class="text-sm font-medium">{{ label }}</p>

    <ul v-if="modelValue.length" :class="ruledListClass" class="text-sm">
      <li
        v-for="attachment in modelValue"
        :key="attachment.id"
        class="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
      >
        <span class="min-w-0 break-words">
          {{ attachment.name }}
          <span class="text-xs text-muted-foreground">({{ sizeText(attachment.size) }})</span>
        </span>
        <span class="flex flex-wrap gap-1">
          <Button
            v-if="attachment.contentType === 'application/pdf'"
            variant="ghost"
            size="sm"
            :aria-label="`Ler ${attachment.name}`"
            @click="reading = attachment.id"
            >Ler</Button
          >
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`Ver ${attachment.name}`"
            @click="open(attachment, 'view')"
            >Ver</Button
          >
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`Baixar ${attachment.name}`"
            @click="open(attachment, 'download')"
            >Baixar</Button
          >
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`Substituir ${attachment.name}`"
            @click="startReplace(attachment)"
            >Substituir</Button
          >
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`Remover ${attachment.name}`"
            @click="remove(attachment)"
            >Remover</Button
          >
        </span>
        <PdfViewer
          v-if="reading === attachment.id"
          class="w-full"
          :attachment="attachment"
          @close="reading = null"
        />
      </li>
    </ul>
    <p v-else-if="!mine.length" class="text-sm text-muted-foreground">Nenhum arquivo.</p>

    <ul v-if="mine.length" class="space-y-1 text-sm">
      <li v-for="entry in mine" :key="entry.id" class="flex flex-wrap items-center gap-2">
        <span class="min-w-0 break-words">{{ entry.name }}</span>
        <progress
          v-if="entry.status === 'uploading'"
          :value="entry.progress ?? undefined"
          max="100"
          :aria-label="`${entry.progress === null ? 'Preparando' : 'Enviando'} ${entry.name}`"
        />
        <span class="text-xs text-muted-foreground">
          <template v-if="entry.status !== 'uploading'">{{ entry.message }}</template>
          <template v-else>{{
            entry.progress === null ? 'Preparando…' : `${Math.round(entry.progress)}%`
          }}</template>
        </span>
        <Button
          v-if="entry.status === 'uploading'"
          variant="ghost"
          size="sm"
          :aria-label="`Cancelar envio de ${entry.name}`"
          @click="uploads.cancel(entry.id)"
          >Cancelar envio</Button
        >
        <template v-else>
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`Tentar de novo: ${entry.name}`"
            @click="uploads.retry(entry.id)"
            >Tentar de novo</Button
          >
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`Descartar ${entry.name}`"
            @click="uploads.dismiss(entry.id)"
            >Descartar</Button
          >
        </template>
      </li>
    </ul>

    <div class="flex flex-wrap items-center gap-2">
      <input
        :id="`item-${fieldKey}-arquivo`"
        ref="picker"
        type="file"
        class="sr-only"
        :accept="ACCEPT[kind]"
        :multiple="replacingId === null"
        :aria-label="`Escolher arquivo para ${label}`"
        @change="onPick"
      />
      <Button variant="outline" size="sm" :disabled="full" @click="addFile"
        >Adicionar arquivo</Button
      >
      <span v-if="full" class="text-xs text-muted-foreground"
        >Limite de {{ ATTACHMENTS_PER_FIELD_MAX }} arquivos neste campo.</span
      >
    </div>
    <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
  </div>
</template>
