import { computed, watch } from 'vue'
import { useAuthStore } from '@/core/auth/auth.store'
import { useFocusStore } from './focus.store'

/** Liga as sessões de foco à conta do usuário. Sair da conta encerra as assinaturas. */
export function useFocusData(): void {
  const auth = useAuthStore()
  const focus = useFocusStore()
  const uid = computed(() => auth.user?.uid ?? null)
  watch(
    uid,
    (id) => {
      if (id) focus.connect(id)
      else focus.disconnect()
    },
    { immediate: true },
  )
}
