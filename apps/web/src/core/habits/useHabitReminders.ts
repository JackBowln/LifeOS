import { computed, onScopeDispose, ref, type ComputedRef } from 'vue'
import type { Habit } from '@lifeos/contracts'
import { HABIT_REMINDER_RULE } from '@/core/automations/alert-rules'
import { env } from '@/core/config/env'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { todayIn } from '@/core/work/work.logic'
import { dueReminders } from './habits.logic'
import { useHabitsStore } from './habits.store'
import { useHabitsData } from './useHabitsData'

/**
 * Lembretes de hábitos já no horário (ADR-120), conferidos a cada meio minuto com o app aberto.
 * Desligados nas preferências, não abrem assinatura nem devolvem nada.
 */
export function useHabitReminders(): { due: ComputedRef<Habit[]>; today: ComputedRef<string> } {
  const habits = useHabitsStore()
  const preferences = usePreferencesStore()
  const now = ref(new Date())
  const timer = setInterval(() => (now.value = new Date()), 30_000)
  onScopeDispose(() => clearInterval(timer))

  const enabled = computed(
    () => !preferences.prefs.disabledAlertRules.includes(HABIT_REMINDER_RULE),
  )
  const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)
  const today = computed(() => todayIn(timeZone.value, now.value))
  useHabitsData(() => (enabled.value ? today.value : null))

  const due = computed(() =>
    enabled.value && habits.loaded
      ? dueReminders(
          habits.habits,
          (id) => habits.checkinsOf(id).get(today.value),
          now.value,
          today.value,
          timeZone.value,
        )
      : [],
  )
  return { due, today }
}
