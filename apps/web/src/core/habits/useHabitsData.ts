import { watch } from 'vue'
import { useAuthStore } from '@/core/auth/auth.store'
import { useHabitsStore } from './habits.store'

/**
 * Liga os hábitos à conta do usuário. Sem `day`, os check-ins são carregados por completo (ADR-055).
 * Com `day`, só os da data devolvida (ADR-086); nulo não abre assinatura (ex.: bloco oculto).
 */
export function useHabitsData(day?: () => string | null): void {
  const auth = useAuthStore()
  const habits = useHabitsStore()
  watch(
    () => [auth.user?.uid ?? null, day?.() ?? null] as const,
    ([uid, date]) => {
      if (!uid) habits.stop()
      else if (!day) habits.start(uid)
      else if (date) habits.start(uid, date)
    },
    { immediate: true },
  )
}
