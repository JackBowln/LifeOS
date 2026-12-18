import { watch } from 'vue'
import { useAuthStore } from '@/core/auth/auth.store'
import { useInterviewsStore } from './interviews.store'

/** Liga as entrevistas à conta do usuário. Sem espaço: os dados são privados. */
export function useInterviewsData(): void {
  const auth = useAuthStore()
  const interviews = useInterviewsStore()
  watch(
    () => auth.user?.uid ?? null,
    (uid) => {
      if (uid) interviews.start(uid)
      else interviews.stop()
    },
    { immediate: true },
  )
}
