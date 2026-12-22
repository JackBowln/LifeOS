<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { Attachment } from '@lifeos/contracts'
import { readAttachment } from '@/core/attachments/attachments.repo'

/**
 * Prévia de uma imagem na galeria. Lê os bytes com a sessão da pessoa e mostra por endereço local,
 * sem link público. Usa a miniatura quando ela existe; anexos antigos mostram a imagem inteira.
 */
const props = defineProps<{ attachment: Attachment; alt?: string }>()

const source = computed(() =>
  props.attachment.thumbPath
    ? { path: props.attachment.thumbPath, type: 'image/jpeg' }
    : { path: props.attachment.path, type: props.attachment.contentType },
)
const url = ref<string | null>(null)
const failed = ref(false)
let current: string | null = null

function release(): void {
  if (current) URL.revokeObjectURL(current)
  current = null
}

watch(
  () => source.value.path,
  async (path) => {
    release()
    url.value = null
    failed.value = false
    try {
      const next = URL.createObjectURL(await readAttachment(path, source.value.type))
      // A prop pode ter trocado enquanto a imagem carregava.
      if (path !== source.value.path) URL.revokeObjectURL(next)
      else {
        current = next
        url.value = next
      }
    } catch {
      failed.value = true
    }
  },
  { immediate: true },
)

onBeforeUnmount(release)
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
