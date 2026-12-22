<script setup lang="ts">
import type { Attachment } from '@lifeos/contracts'
import { useAttachmentUrl } from '@/core/attachments/useAttachmentUrl'

/**
 * Prévia de uma imagem na galeria. Lê os bytes com a sessão da pessoa e mostra por endereço local,
 * sem link público. Usa a miniatura quando ela existe; anexos antigos mostram a imagem inteira.
 */
const props = defineProps<{ attachment: Attachment; alt?: string }>()

const { url, failed } = useAttachmentUrl(() =>
  props.attachment.thumbPath
    ? { path: props.attachment.thumbPath, type: 'image/jpeg' }
    : { path: props.attachment.path, type: props.attachment.contentType },
)
</script>

<template>
  <img
    v-if="url"
    :src="url"
    :alt="alt ?? attachment.name"
    class="h-32 w-full rounded-md bg-muted object-cover"
  />
  <p
    v-else-if="failed"
    role="img"
    :aria-label="`Não foi possível carregar ${attachment.name}`"
    class="flex h-32 items-center justify-center rounded-md bg-muted text-xs text-muted-foreground"
  >
    Sem prévia
  </p>
  <div v-else class="h-32 rounded-md bg-muted" aria-hidden="true" />
</template>
