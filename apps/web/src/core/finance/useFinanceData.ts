import { watch } from 'vue'
import { useAuthStore } from '@/core/auth/auth.store'
import { useFinanceStore } from './finance.store'

/**
 * Liga os lançamentos à conta do usuário. Sem espaço: os dados são privados. Com `month`, só os do mês
 * devolvido (ADR-087); nulo não abre assinatura (ex.: bloco oculto).
 */
export function useFinanceData(month?: () => string | null): void {
  const auth = useAuthStore()
  const finance = useFinanceStore()
  watch(
    () => [auth.user?.uid ?? null, month?.() ?? null] as const,
    ([uid, value]) => {
      if (!uid) finance.stop()
      else if (!month) finance.start(uid)
      else if (value) finance.start(uid, value)
    },
    { immediate: true },
  )
}
