import { computed, onScopeDispose, ref, watch } from 'vue'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import {
  GOOGLE_SYNC_STALE_MS,
  GoogleEventSchema,
  type GoogleEvent,
  type IntegrationStatus,
} from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { env } from '@/core/config/env'
import { getFirebase } from '@/core/firebase/firebase'
import { connectionProblem } from '@/core/integrations/connection.logic'
import {
  IntegrationApiError,
  subscribeIntegrationStatus,
  syncGoogleCalendar,
} from '@/core/integrations/integrations.api'
import { isOnline } from '@/core/offline/network'

/**
 * Eventos do Google Calendar nos meses pedidos (ADR-142). Sem conta conectada, não lê nada além do
 * status. Ao abrir, pede uma leitura nova se a última já tiver alguns minutos.
 */
export function useGoogleEvents(months: () => readonly string[]) {
  const uid = env.googleCalendar ? useAuthStore().user?.uid : undefined
  const status = ref<IntegrationStatus | null>(null)
  const events = ref<GoogleEvent[]>([])
  const syncing = ref(false)
  const syncError = ref<string | null>(null)
  const readFailed = ref(false)

  async function sync(): Promise<void> {
    if (syncing.value) return
    syncing.value = true
    syncError.value = null
    try {
      await syncGoogleCalendar()
    } catch (error) {
      syncError.value =
        error instanceof IntegrationApiError ? error.message : 'Não foi possível atualizar agora.'
    } finally {
      syncing.value = false
    }
  }

  const connectedAt = computed(() => status.value?.connectedAt ?? null)
  if (uid) {
    onScopeDispose(
      subscribeIntegrationStatus(uid, 'google-calendar', (next) => (status.value = next)),
    )
    // Uma vez por conexão: uma falha não vira laço, e o botão Atualizar continua disponível.
    watch(connectedAt, (at) => {
      if (!at || status.value?.issue || !isOnline.value) return
      const age = Date.now() - Date.parse(status.value?.lastSuccessAt ?? '')
      if (!(age < GOOGLE_SYNC_STALE_MS)) void sync()
    })
    watch(
      [connectedAt, () => [...new Set(months())].sort().join()],
      ([at, wanted], _previous, onCleanup) => {
        events.value = []
        readFailed.value = false
        if (!at) return
        onCleanup(
          onSnapshot(
            query(
              collection(getFirebase().db, 'users', uid, 'googleEvents'),
              where('months', 'array-contains-any', wanted.split(',')),
            ),
            (snapshot) => {
              events.value = snapshot.docs.flatMap((entry) => {
                const parsed = GoogleEventSchema.safeParse(entry.data())
                return parsed.success ? [parsed.data] : []
              })
            },
            () => (readFailed.value = true),
          ),
        )
      },
      { immediate: true },
    )
  }

  /** O aviso gravado na conexão explica melhor do que a mensagem da última tentativa. */
  const problem = computed(() => {
    if (!status.value) return null
    if (readFailed.value) return 'Não foi possível ler os eventos copiados do Google Calendar.'
    return connectionProblem(status.value)?.text ?? syncError.value
  })

  return { status, events, syncing, problem, sync }
}
