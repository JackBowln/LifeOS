import { nextTick, ref } from 'vue'

/**
 * Trava o formulário durante o envio. O registro novo aparece na lista antes da confirmação do
 * servidor; sem a trava, limpar o formulário apagaria o que já estivesse sendo digitado.
 */
export function useFormLock() {
  const locked = ref(false)

  async function whileLocked(action: () => Promise<void>): Promise<void> {
    if (locked.value) return
    const focused = document.activeElement
    locked.value = true
    try {
      await action()
    } finally {
      locked.value = false
      // Desabilitar o campo tira o foco dele: devolve, para quem usa teclado seguir dali.
      await nextTick()
      if (document.activeElement === document.body && focused instanceof HTMLElement)
        focused.focus({ preventScroll: true })
    }
  }

  return { locked, whileLocked }
}
