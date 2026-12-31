import { useToastStore } from './toast.store'

/** Abre o menu de compartilhar do aparelho; sem ele, copia e avisa. */
export async function sendText(
  text: string,
  notices: { copied: string; failed: string },
): Promise<void> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text })
      return
    } catch (cause) {
      // Fechar o menu do aparelho não é erro. Os outros casos seguem para a cópia.
      if (cause instanceof DOMException && cause.name === 'AbortError') return
    }
  }
  const toast = useToastStore()
  try {
    await navigator.clipboard.writeText(text)
    toast.show({ text: notices.copied })
  } catch {
    toast.show({ text: notices.failed, failed: true })
  }
}
