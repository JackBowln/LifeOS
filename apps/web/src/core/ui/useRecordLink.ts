import { onScopeDispose, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/**
 * Abre o registro indicado no endereço (`?param=id`) assim que a lista chega, e tira o parâmetro
 * do endereço (ADR-111). A tela procura o registro no que a conta já pode ler: o id sozinho não dá acesso.
 */
export function useRecordLink(
  param: string,
  ready: () => boolean,
  open: (id: string) => unknown,
): void {
  const route = useRoute()
  const router = useRouter()
  watch(
    [() => route.query[param], ready],
    ([id, isReady]) => {
      if (typeof id !== 'string' || !isReady) return
      open(id)
      void router.replace({ query: { ...route.query, [param]: undefined } })
    },
    { immediate: true },
  )
}

/**
 * Atende `?novo=1`, usado pelo botão + e pela busca (ADR-133): `prepare` deixa o formulário à vista
 * e devolve o id do campo que recebe o foco, ou null para não mexer na tela. Quem começou a digitar
 * antes de os dados chegarem fica onde está.
 */
export function useCreateLink(
  ready: () => boolean,
  prepare: () => string | null | Promise<string | null>,
  param = 'novo',
): void {
  const route = useRoute()
  let typed = false
  const onInput = () => (typed = true)
  document.addEventListener('input', onInput)
  onScopeDispose(() => document.removeEventListener('input', onInput))
  watch(
    () => route.query[param],
    () => (typed = false),
    { flush: 'sync' },
  )
  useRecordLink(param, ready, async () => {
    const id = typed ? null : await prepare()
    if (!id) return
    // Um quadro depois: ao trocar de tela, o roteador ainda vai rolar para o topo.
    await new Promise(requestAnimationFrame)
    if (typed) return
    const field = document.getElementById(id)
    field?.scrollIntoView({ block: 'center' })
    field?.focus()
  })
}
