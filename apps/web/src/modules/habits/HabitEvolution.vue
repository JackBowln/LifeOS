<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, CircleDashed, CircleSlash2, Clock, Pause, X } from 'lucide-vue-next'
import type { Habit } from '@lifeos/contracts'
import { useHabitsStore } from '@/core/habits/habits.store'
import { dayState, weeklyRates, type DayState } from '@/core/habits/habits.logic'
import {
  longDate,
  monthGrid,
  monthOf,
  monthTitle,
  shiftMonth,
  weekdayHeaders,
} from '@/core/work/calendar.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** Evolução de um hábito: calendário do mês e taxa por semana (ADR-120). */
const props = defineProps<{
  options: Habit[]
  today: string
  startOf: (habit: Habit) => string
}>()

const WEEKS = 12
const STATES: { state: DayState; label: string; icon: typeof Check; tone: string }[] = [
  { state: 'feito', label: 'Feito', icon: Check, tone: 'text-primary' },
  { state: 'parcial', label: 'Parcial', icon: CircleDashed, tone: 'text-foreground' },
  { state: 'falhou', label: 'Não feito', icon: X, tone: 'text-destructive' },
  { state: 'pendente', label: 'Pendente', icon: Clock, tone: 'text-foreground' },
  { state: 'pausa', label: 'Pausado', icon: Pause, tone: 'text-muted-foreground' },
  { state: 'folga', label: 'Folga', icon: CircleSlash2, tone: 'text-muted-foreground' },
]

const habits = useHabitsStore()
const preferences = usePreferencesStore()
const chosenId = ref('')
const habit = computed(
  () => props.options.find((item) => item.id === chosenId.value) ?? props.options[0]!,
)
const start = computed(() => props.startOf(habit.value))
const checkins = computed(() => habits.checkinsOf(habit.value.id))

const weekStart = computed(() => preferences.prefs.firstDayOfWeek)
const month = ref(monthOf(props.today))
const monthKey = computed(() => month.value.year * 12 + month.value.month)
const keyOf = (date: string) => monthOf(date).year * 12 + monthOf(date).month

const weeks = computed(() =>
  monthGrid(month.value, weekStart.value).map((week) =>
    week.map((date) => {
      if (!date) return null
      const state = dayState(habit.value, checkins.value.get(date), date, props.today, start.value)
      return { date, view: STATES.find((item) => item.state === state) }
    }),
  ),
)

const shortDate = (date: string) => `${date.slice(8)}/${date.slice(5, 7)}`
/** Só as semanas em que o hábito já existia. */
const rates = computed(() =>
  weeklyRates(
    habit.value,
    checkins.value,
    { today: props.today, startDate: start.value, weekStart: weekStart.value },
    WEEKS,
  ).filter((week) => week.to >= start.value),
)
</script>

<template>
  <div class="space-y-6">
    <div class="max-w-sm space-y-1">
      <label for="evolucao-habito" class="text-sm font-medium">Hábito</label>
      <select
        id="evolucao-habito"
        :value="habit.id"
        :class="fieldClass"
        @change="chosenId = ($event.target as HTMLSelectElement).value"
      >
        <option v-for="item in options" :key="item.id" :value="item.id">
          {{ item.name }}{{ item.state === 'archived' ? ' (arquivado)' : '' }}
        </option>
      </select>
    </div>

    <div class="grid gap-x-8 gap-y-8 lg:grid-cols-2">
      <div class="space-y-3">
        <div class="flex items-center justify-between gap-2">
          <h3 id="evolucao-mes" aria-live="polite" class="text-sm font-semibold">
            <span class="inline-block first-letter:uppercase">{{ monthTitle(month) }}</span>
          </h3>
          <div class="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              aria-label="Mês anterior"
              :disabled="monthKey <= keyOf(start)"
              @click="month = shiftMonth(month, -1)"
              >‹</Button
            >
            <Button
              variant="outline"
              size="sm"
              aria-label="Próximo mês"
              :disabled="monthKey >= keyOf(today)"
              @click="month = shiftMonth(month, 1)"
              >›</Button
            >
          </div>
        </div>
        <table class="w-full table-fixed text-center text-sm" aria-labelledby="evolucao-mes">
          <thead>
            <tr>
              <th
                v-for="name in weekdayHeaders(weekStart)"
                :key="name"
                scope="col"
                class="pb-1 text-xs font-medium capitalize text-muted-foreground"
              >
                {{ name }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(week, weekIndex) in weeks" :key="weekIndex">
              <td
                v-for="(cell, cellIndex) in week"
                :key="cellIndex"
                :data-date="cell?.date"
                class="h-12 border border-border p-1 align-top"
              >
                <template v-if="cell">
                  <span
                    aria-hidden="true"
                    class="block text-xs tabular-nums"
                    :class="cell.date === today ? 'font-bold' : 'text-muted-foreground'"
                    >{{ Number(cell.date.slice(8)) }}</span
                  >
                  <component
                    :is="cell.view.icon"
                    v-if="cell.view"
                    aria-hidden="true"
                    class="mx-auto size-4"
                    :class="cell.view.tone"
                  />
                  <span class="sr-only"
                    >{{ longDate(cell.date) }}: {{ cell.view?.label ?? 'sem dados' }}</span
                  >
                </template>
              </td>
            </tr>
          </tbody>
        </table>
        <ul
          aria-label="Legenda do calendário"
          class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
        >
          <li v-for="item in STATES" :key="item.state" class="flex items-center gap-1">
            <component :is="item.icon" aria-hidden="true" class="size-3.5" :class="item.tone" />
            {{ item.label }}
          </li>
        </ul>
      </div>

      <div class="space-y-3">
        <h3 id="evolucao-semanas" class="text-sm font-semibold">Dias cumpridos por semana</h3>
        <ol aria-labelledby="evolucao-semanas" class="space-y-2 text-sm">
          <li v-for="week in rates" :key="week.from" class="space-y-1">
            <p class="flex justify-between gap-3 tabular-nums">
              <span>{{ shortDate(week.from) }} a {{ shortDate(week.to) }}</span>
              <span>{{
                week.rate === null
                  ? 'sem dias para contar'
                  : `${week.rate}% (${week.done} de ${week.scheduled})`
              }}</span>
            </p>
            <div aria-hidden="true" class="h-2 rounded-r-sm bg-muted">
              <div
                class="h-full rounded-r-sm bg-primary forced-colors:bg-[CanvasText]"
                :style="{ width: `${week.rate ?? 0}%` }"
              />
            </div>
          </li>
        </ol>
        <p class="text-xs text-muted-foreground">
          Folgas, pausas e o dia de hoje ainda pendente não entram na conta. Se você mudar os dias
          ou a meta, o histórico é recalculado com os novos.
        </p>
      </div>
    </div>
  </div>
</template>
