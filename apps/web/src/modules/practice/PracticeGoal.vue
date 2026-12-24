<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { PRACTICE_GOAL_MAX, PracticeGoalSchema, type PracticeKind } from '@lifeos/contracts'
import { KIND_LABEL, goalText, weeklyMinutes } from '@/core/practice/practice.logic'
import { usePracticeStore } from '@/core/practice/practice.store'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** Meta semanal e minutos por semana de um tipo de prática (ADR-125). */
const props = defineProps<{ kind: PracticeKind; today: string }>()

const WEEKS = 8
const practice = usePracticeStore()
const preferences = usePreferencesStore()

const goal = computed(() => preferences.prefs.practiceGoals[props.kind])
const draft = ref<number | string>('')
const error = ref<string | null>(null)
const saved = ref<string | null>(null)
watch(goal, (value) => (draft.value = value ?? ''), { immediate: true })

const weeks = computed(() =>
  weeklyMinutes(props.kind, practice.items, practice.sessions, {
    today: props.today,
    weekStart: preferences.prefs.firstDayOfWeek,
    count: WEEKS,
  }),
)
/** A escala inclui a meta, para a linha dela caber no gráfico. */
const max = computed(() => Math.max(1, goal.value ?? 0, ...weeks.value.map((week) => week.minutes)))
const percentOf = (minutes: number) => `${(minutes / max.value) * 100}%`
const shortDate = (date: string) => `${date.slice(8)}/${date.slice(5, 7)}`

function save(): void {
  error.value = null
  saved.value = null
  const raw = String(draft.value).trim()
  const parsed = PracticeGoalSchema.nullable().safeParse(raw === '' ? null : Number(raw))
  if (!parsed.success) {
    error.value = parsed.error.issues[0]?.message ?? 'Meta inválida'
    return
  }
  preferences.update({
    practiceGoals: { ...preferences.prefs.practiceGoals, [props.kind]: parsed.data },
  })
  saved.value = parsed.data === null ? 'Meta removida.' : 'Meta salva.'
}
</script>

<template>
  <div role="group" :aria-labelledby="`meta-${kind}`" class="space-y-4">
    <div class="space-y-1">
      <h3 :id="`meta-${kind}`" class="font-semibold">{{ KIND_LABEL[kind] }}</h3>
      <p class="text-sm">{{ goalText(weeks.at(-1)?.minutes ?? 0, goal) }}</p>
    </div>

    <form class="space-y-1" novalidate @submit.prevent="save">
      <label :for="`meta-${kind}-minutos`" class="text-sm font-medium">
        Meta por semana, em minutos
      </label>
      <div class="flex max-w-xs gap-2">
        <input
          :id="`meta-${kind}-minutos`"
          v-model="draft"
          type="number"
          min="1"
          :max="PRACTICE_GOAL_MAX"
          step="1"
          placeholder="Sem meta"
          :aria-invalid="error ? 'true' : undefined"
          :aria-describedby="error ? `meta-${kind}-erro` : undefined"
          :class="fieldClass"
        />
        <Button type="submit" variant="outline">Salvar meta</Button>
      </div>
      <p v-if="error" :id="`meta-${kind}-erro`" role="alert" class="text-sm text-destructive">
        {{ error }}
      </p>
      <p v-else-if="saved" role="status" class="text-sm text-muted-foreground">{{ saved }}</p>
    </form>

    <div class="space-y-2">
      <h4 :id="`meta-${kind}-semanas`" class="text-sm font-medium">Minutos por semana</h4>
      <ol :aria-labelledby="`meta-${kind}-semanas`" class="space-y-2 text-sm">
        <li v-for="week in weeks" :key="week.from" class="space-y-1">
          <p class="flex justify-between gap-3 tabular-nums">
            <span>{{ shortDate(week.from) }} a {{ shortDate(week.to) }}</span>
            <span>
              {{ week.minutes }} min<template v-if="goal !== null && week.minutes >= goal"
                >, meta cumprida</template
              >
            </span>
          </p>
          <div aria-hidden="true" class="relative h-2 rounded-r-sm bg-muted">
            <div
              class="h-full rounded-r-sm bg-primary forced-colors:bg-[CanvasText]"
              :style="{ width: percentOf(week.minutes) }"
            />
            <div
              v-if="goal !== null"
              class="absolute top-0 -bottom-1 w-0.5 -translate-x-full bg-foreground forced-colors:bg-[Highlight]"
              :style="{ left: percentOf(goal) }"
            />
          </div>
        </li>
      </ol>
      <p v-if="goal !== null" class="text-xs text-muted-foreground">
        A linha vertical marca a meta atual, de {{ goal }} min, também nas semanas passadas.
      </p>
    </div>
  </div>
</template>
