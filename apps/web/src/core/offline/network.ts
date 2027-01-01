import { readonly, ref } from 'vue'
import { OfflineError } from './errors'

/** O navegador só garante o "sem rede". Com rede, o servidor ainda pode estar fora de alcance. */
const connected = () => typeof navigator === 'undefined' || navigator.onLine !== false
const online = ref(connected())

/** O evento do navegador pode se perder (app suspenso no celular, Firefox): lê o estado de novo. */
export function refreshOnline(): void {
  online.value = connected()
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => (online.value = true))
  window.addEventListener('offline', () => (online.value = false))
  document.addEventListener('visibilitychange', refreshOnline)
}

export const isOnline = readonly(online)

/** Para o que não entra na fila: sem isto, o Firestore esperaria a rede e a tela ficaria presa. */
export function assertOnline(): void {
  if (!online.value) throw new OfflineError()
}

const REACH_MS = 10_000

/**
 * Sem resposta do servidor, a gravação simples do Firestore espera para sempre. Aqui ela desiste e segue
 * para a fila. Se a primeira ainda chegar depois, o envio reconhece o registro já gravado.
 */
export function withinReach<T>(write: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const giveUp = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(Object.assign(new Error('Servidor sem resposta.'), { code: 'unavailable' })),
      REACH_MS,
    )
  })
  return Promise.race([write, giveUp]).finally(() => clearTimeout(timer))
}

/** O servidor não respondeu: a gravação pode ir para a fila. */
export function isUnreachable(cause: unknown): boolean {
  return cause instanceof Error && 'code' in cause && cause.code === 'unavailable'
}
