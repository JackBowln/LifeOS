/** Servidores do login: a conta (identitytoolkit) e a renovação da sessão (securetoken). */
const AUTH_HOSTS = /(identitytoolkit|securetoken)\.googleapis\.com/

/**
 * O Firebase confirma a conta no servidor antes de dizer quem entrou e, com sinal ruim, espera até 30 s
 * por pedido. Aqui esses pedidos desistem juntos depois de `ms`, e ele segue com a sessão guardada
 * (ADR-162). O SDK não tem opção para isso, mas lê `window.fetch` a cada pedido.
 * Devolve como desfazer, que diz se algum pedido foi interrompido.
 */
export function limitAuthStart(ms: number): () => boolean {
  const original = window.fetch
  const limit = AbortSignal.timeout(ms)
  let interrupted = false
  window.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    if (!AUTH_HOSTS.test(url)) return original(input, init)
    try {
      return await original(input, { ...init, signal: limit })
    } catch (error) {
      interrupted = true
      throw error
    }
  }
  return () => {
    window.fetch = original
    return interrupted
  }
}
