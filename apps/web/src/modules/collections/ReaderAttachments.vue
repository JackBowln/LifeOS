<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Attachment, Item } from '@lifeos/contracts'
import { openAttachment } from '@/core/attachments/attachments.repo'
import Button from '@/shared/ui/Button.vue'
import PdfViewer from './PdfViewer.vue'

/**
 * Anexos do item para quem só lê (ADR-073, limite fechado em ADR-076): Ver e Baixar, sem editar.
 * Mesmos rótulos do formulário de item.
 */
const props = defineProps<{ item: Item }>()

const files = computed<Attachment[]>(() => [
  ...props.item.photos,
  ...Object.values(props.item.values).flatMap((value) => (Array.isArray(value) ? value : [])),
  ...(props.item.warranty?.receipts ?? []),
])
const error = ref<string | null>(null)
/** PDF aberto no leitor. Nulo quando nenhum está aberto. */
const reading = ref<string | null>(null)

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
  <ul v-if="files.length" class="flex flex-col items-start gap-1">
    <li v-for="attachment in files" :key="attachment.id" class="flex flex-wrap items-center gap-1">
      <span class="break-all text-sm">{{ attachment.name }}</span>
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
    </li>
    <PdfViewer
      v-if="reading"
      :key="reading"
      class="w-full"
      :attachment="files.find((file) => file.id === reading) ?? files[0]!"
      @close="reading = null"
    />
    <li v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</li>
  </ul>
  <span v-else class="text-sm text-muted-foreground">—</span>
</template>
