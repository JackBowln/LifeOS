import { watch } from 'vue'
import { useAuthStore } from '@/core/auth/auth.store'
import { usePracticeStore } from './practice.store'

/** Liga a prática à conta do usuário. Sem espaço: os dados são privados. */
export function usePracticeData(): void {
  const auth = useAuthStore()
  const practice = usePracticeStore()
  watch(
    () => auth.user?.uid ?? null,
    (uid) => {
      if (uid) practice.start(uid)
      else practice.stop()
    },
    { immediate: true },
  )
}
