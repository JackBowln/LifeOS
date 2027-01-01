import { onScopeDispose, watch } from 'vue'
import { isOnline, refreshOnline } from './network'
import { outbox } from './outbox'
import { flushOutbox } from './sync'

const RETRY_MS = 30_000

/** Envia a fila ao abrir o app, ao voltar a conexão e a cada nova alteração. */
export function useOutboxSync(): void {
  watch([isOnline, outbox.entries], () => void flushOutbox(), { immediate: true })
  // O navegador pode dizer que há rede quando o servidor não responde: tenta de novo.
  const timer = setInterval(() => {
    refreshOnline()
    void flushOutbox()
  }, RETRY_MS)
  onScopeDispose(() => clearInterval(timer))
}
