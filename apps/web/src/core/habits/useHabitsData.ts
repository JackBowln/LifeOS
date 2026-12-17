import { computed, watch } from 'vue'
import { useAuthStore } from '@/core/auth/auth.store'
import { env } from '@/core/config/env'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { todayIn } from '@/core/work/work.logic'
import { historyStart } from './habits.logic'
import { useHabitsStore } from './habits.store'

/**
 * Liga os hábitos à conta do usuário e ao fuso de preferência. O histórico carregado começa em
 * HISTORY_DAYS dias atrás. Se o app ficar aberto de um dia para o outro, recarregar a página
 * atualiza a janela.
 */
export function useHabitsData(): void {
  const auth = useAuthStore()
  const preferences = usePreferencesStore()
  const habits = useHabitsStore()
  const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)
  watch(
    () => [auth.user?.uid ?? null, timeZone.value] as const,
    ([uid, zone]) => {
      if (uid) habits.start(uid, historyStart(todayIn(zone)))
      else habits.stop()
    },
    { immediate: true },
  )
}
