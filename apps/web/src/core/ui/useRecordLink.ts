import { watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/**
 * Abre o registro indicado no endereço (`?param=id`) assim que a lista chega, e limpa o endereço
 * (ADR-111). A tela procura o registro no que a conta já pode ler: o id sozinho não dá acesso.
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
      void router.replace({ query: {} })
    },
    { immediate: true },
  )
}
