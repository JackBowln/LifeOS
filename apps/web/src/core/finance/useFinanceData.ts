import { watch } from 'vue'
import { useAuthStore } from '@/core/auth/auth.store'
import { useFinanceStore } from './finance.store'

/** Liga os lançamentos à conta do usuário. Sem espaço: os dados são privados. */
export function useFinanceData(): void {
  const auth = useAuthStore()
  const finance = useFinanceStore()
  watch(
    () => auth.user?.uid ?? null,
    (uid) => {
      if (uid) finance.start(uid)
      else finance.stop()
    },
    { immediate: true },
  )
}
