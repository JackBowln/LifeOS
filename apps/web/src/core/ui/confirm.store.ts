import { defineStore } from 'pinia'
import { shallowRef } from 'vue'

export interface ConfirmRequest {
  title: string
  /** O que será perdido ou quem será afetado. */
  text: string
  /** Verbo do botão ("Excluir sessão"), nunca "OK". */
  action: string
  destructive?: boolean
}

/** Pedido de confirmação do app (ADR-132). `app/ConfirmHost.vue` desenha; um pedido por vez. */
export const useConfirmStore = defineStore('confirm', () => {
  const current = shallowRef<ConfirmRequest | null>(null)
  let resolve: ((accepted: boolean) => void) | null = null

  function answer(accepted: boolean): void {
    const done = resolve
    resolve = null
    current.value = null
    done?.(accepted)
  }

  /** Um pedido novo recusa o anterior: nada acontece sem resposta. */
  function ask(request: ConfirmRequest): Promise<boolean> {
    answer(false)
    current.value = request
    return new Promise((done) => {
      resolve = done
    })
  }

  return { current, ask, answer }
})
