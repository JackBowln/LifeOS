import { watch } from 'vue'
import { useAuthStore } from '@/core/auth/auth.store'
import { useHabitsStore } from './habits.store'

/** Liga os hábitos à conta do usuário. Os check-ins são carregados por completo (ADR-055). */
export function useHabitsData(): void {
  const auth = useAuthStore()
  const habits = useHabitsStore()
  watch(
    () => auth.user?.uid ?? null,
    (uid) => {
      if (uid) habits.start(uid)
      else habits.stop()
    },
    { immediate: true },
  )
}
