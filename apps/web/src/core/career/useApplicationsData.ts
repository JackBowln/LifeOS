import { watch } from 'vue'
import { useAuthStore } from '@/core/auth/auth.store'
import { useApplicationsStore } from './applications.store'

/** Liga as candidaturas à conta do usuário. Sem espaço: os dados são privados. */
export function useApplicationsData(): void {
  const auth = useAuthStore()
  const applications = useApplicationsStore()
  watch(
    () => auth.user?.uid ?? null,
    (uid) => {
      if (uid) applications.start(uid)
      else applications.stop()
    },
    { immediate: true },
  )
}
