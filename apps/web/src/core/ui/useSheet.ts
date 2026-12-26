import { onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { useConfirmStore, type ConfirmRequest } from './confirm.store'

/**
 * Abre e fecha uma FormSheet sem perder o que foi digitado (ADR-132). Voltar no navegador fecha a
 * folha e continua na tela. `question` troca o texto da pergunta para um modo que não é formulário.
 */
export function useSheet(
  isDirty: () => boolean,
  question?: Pick<ConfirmRequest, 'title' | 'text'>,
) {
  const open = ref(false)
  const confirm = useConfirmStore()

  /** Devolve falso se a pessoa preferiu continuar editando. */
  async function dismiss(): Promise<boolean> {
    if (open.value && isDirty()) {
      const discard = await confirm.ask({
        title: 'Descartar o que você digitou?',
        text: 'O que está nesta folha ainda não foi salvo e será perdido.',
        ...question,
        action: 'Descartar',
        destructive: true,
      })
      if (!discard) return false
    }
    open.value = false
    return true
  }

  function onBeforeUnload(event: BeforeUnloadEvent): void {
    if (open.value && isDirty()) event.preventDefault()
  }
  onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))
  onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))
  onBeforeRouteLeave(async (_to, from) => {
    if (!open.value) return true
    // Ao voltar, o navegador já trocou o endereço; por link, só troca depois desta resposta.
    const back = window.history.state?.current !== from.fullPath
    return (await dismiss()) && !back
  })
  // Quando a tela guarda no endereço o que está aberto, voltar também não sai dela.
  onBeforeRouteUpdate(async (_to, from) => {
    if (!open.value || window.history.state?.current === from.fullPath) return true
    await dismiss()
    return false
  })

  return { open, dismiss }
}
