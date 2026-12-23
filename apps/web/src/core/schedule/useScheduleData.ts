import { watch } from 'vue'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useScheduleStore } from './schedule.store'

/**
 * Liga as folgas ao espaço ativo. Com `from`, só os períodos que terminam a partir da data devolvida;
 * nulo não abre assinatura (ex.: bloco oculto).
 */
export function useScheduleData(from?: () => string | null): void {
  const spaces = useSpacesStore()
  const schedule = useScheduleStore()
  watch(
    () => [spaces.activeSpace?.id ?? null, from?.() ?? null] as const,
    ([id, date]) => {
      if (!id) schedule.stop()
      else if (!from) schedule.start(id)
      else if (date) schedule.start(id, date)
    },
    { immediate: true },
  )
}
