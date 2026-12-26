import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { isOnline } from '@/core/offline/network'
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

/**
 * Folha de formulário: compara o rascunho com o que havia ao abrir, para só perguntar quando há
 * algo a perder. `draft` devolve os campos; quem usa os preenche antes de chamar `show`.
 */
export function useDraftSheet(draft: () => unknown) {
  const initial = ref('')
  const dirty = computed(() => JSON.stringify(draft()) !== initial.value)
  const { open, dismiss } = useSheet(() => dirty.value)

  function show(): void {
    initial.value = JSON.stringify(draft())
    open.value = true
  }

  /** Só para telas sem fila de envio: a folha avisa antes de a pessoa preencher. */
  const offline = computed(() => !isOnline.value)

  return { open, dirty, dismiss, show, offline }
}
