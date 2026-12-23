import { watch } from 'vue'
import { useAuthStore } from '@/core/auth/auth.store'
import { useStudiesStore } from './studies.store'

/** Liga os estudos à conta do usuário. Sem espaço: os dados são privados. */
export function useStudiesData(): void {
  const auth = useAuthStore()
  const studies = useStudiesStore()
  watch(
    () => auth.user?.uid ?? null,
    (uid) => {
      if (uid) studies.start(uid)
      else studies.stop()
    },
    { immediate: true },
  )
}
