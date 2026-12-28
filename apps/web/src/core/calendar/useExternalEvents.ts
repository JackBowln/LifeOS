import { computed, onScopeDispose, ref, watch } from 'vue'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import {
  CALENDAR_SYNC_STALE_MS,
  CALENDAR_COLLECTIONS,
  CalendarEventSchema,
  type CalendarEvent,
  type CalendarProvider,
  type IntegrationStatus,
} from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { env } from '@/core/config/env'
import { getFirebase } from '@/core/firebase/firebase'
import { CONNECTION_LABEL, connectionProblem } from '@/core/integrations/connection.logic'
import {
  IntegrationApiError,
  subscribeIntegrationStatus,
  syncGoogleCalendar,
  syncICloudCalendar,
} from '@/core/integrations/integrations.api'
import { isOnline } from '@/core/offline/network'

/**
 * Eventos copiados de um calendário externo nos meses pedidos (ADR-142 e ADR-143). Sem conta conectada, não lê nada além do
 * status. Ao abrir, pede uma leitura nova se a última já tiver alguns minutos.
 */
export function useExternalEvents(
  provider: CalendarProvider,
  months: () => readonly string[],
  timeZone: () => string,
) {
  const label = CONNECTION_LABEL[provider]
  const enabled = provider === 'icloud' ? env.icloudCalendar : env.googleCalendar
  const uid = enabled ? useAuthStore().user?.uid : undefined
  const status = ref<IntegrationStatus | null>(null)
  const events = ref<CalendarEvent[]>([])
  const syncing = ref(false)
  const syncError = ref<string | null>(null)
  const readFailed = ref(false)

  async function sync(): Promise<void> {
    if (syncing.value) return
    syncing.value = true
    syncError.value = null
    try {
      await (provider === 'icloud' ? syncICloudCalendar(timeZone()) : syncGoogleCalendar())
    } catch (error) {
      syncError.value =
        error instanceof IntegrationApiError ? error.message : 'Não foi possível atualizar agora.'
    } finally {
      syncing.value = false
    }
  }

  const connectedAt = computed(() => status.value?.connectedAt ?? null)
  if (uid) {
    onScopeDispose(subscribeIntegrationStatus(uid, provider, (next) => (status.value = next)))
    // Uma vez por conexão: uma falha não vira laço, e o botão Atualizar continua disponível.
    watch(connectedAt, (at) => {
      if (!at || status.value?.issue || !isOnline.value) return
      const age = Date.now() - Date.parse(status.value?.lastSuccessAt ?? '')
      if (!(age < CALENDAR_SYNC_STALE_MS)) void sync()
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
              collection(getFirebase().db, 'users', uid, CALENDAR_COLLECTIONS[provider]),
              where('months', 'array-contains-any', wanted.split(',')),
            ),
            (snapshot) => {
              events.value = snapshot.docs.flatMap((entry) => {
                const parsed = CalendarEventSchema.safeParse(entry.data())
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
    if (readFailed.value) return `Não foi possível ler os eventos copiados do ${label}.`
    return connectionProblem(status.value)?.text ?? syncError.value
  })

  return { provider, label, status, events, syncing, problem, sync }
}
