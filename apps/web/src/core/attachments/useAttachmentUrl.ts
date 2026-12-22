import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { readAttachment } from './attachments.repo'

/**
 * Endereço local de um arquivo do Storage. Lê os bytes com a sessão da pessoa, sem link público, e
 * libera a memória ao trocar de arquivo ou sair da tela.
 */
export function useAttachmentUrl(source: () => { path: string; type: string } | null): {
  url: Ref<string | null>
  failed: Ref<boolean>
} {
  const url = ref<string | null>(null)
  const failed = ref(false)

  function release(): void {
    if (url.value) URL.revokeObjectURL(url.value)
    url.value = null
  }

  watch(
    () => source()?.path,
    async (path, _old, onCleanup) => {
      release()
      failed.value = false
      const file = source()
      if (!path || !file) return
      let current = true
      onCleanup(() => (current = false))
      try {
        const blob = await readAttachment(path, file.type)
        if (current) url.value = URL.createObjectURL(blob)
      } catch {
        if (current) failed.value = true
      }
    },
    { immediate: true },
  )
  onBeforeUnmount(release)

  return { url, failed }
}
