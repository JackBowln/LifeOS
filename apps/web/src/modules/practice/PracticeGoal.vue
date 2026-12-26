<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check } from 'lucide-vue-next'
import { PRACTICE_GOAL_MAX, PracticeGoalSchema, type PracticeKind } from '@lifeos/contracts'
import { KIND_LABEL, goalText, weeklyMinutes } from '@/core/practice/practice.logic'
import { usePracticeStore } from '@/core/practice/practice.store'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** Meta semanal e minutos por semana de um tipo de prática (ADR-125). */
const props = defineProps<{ kind: PracticeKind; today: string }>()

const WEEKS = 8
const practice = usePracticeStore()
const preferences = usePreferencesStore()
const toast = useToastStore()

const goal = computed(() => preferences.prefs.practiceGoals[props.kind])
const draft = ref<number | string>('')
const error = ref<string | null>(null)
const { open, dirty, dismiss, show } = useDraftSheet(() => String(draft.value))

function write(): void {
  draft.value = goal.value ?? ''
  error.value = null
  show()
}

const weeks = computed(() =>
  weeklyMinutes(props.kind, practice.items, practice.sessions, {
    today: props.today,
    weekStart: preferences.prefs.firstDayOfWeek,
    count: WEEKS,
  }),
)
const isEmpty = computed(
  () => goal.value === null && weeks.value.every((week) => week.minutes === 0),
)
/** A escala inclui a meta, para a linha dela caber no gráfico. */
const max = computed(() => Math.max(1, goal.value ?? 0, ...weeks.value.map((week) => week.minutes)))
const percentOf = (minutes: number) => `${(minutes / max.value) * 100}%`
const shortDate = (date: string) => `${date.slice(8)}/${date.slice(5, 7)}`

function save(): void {
  error.value = null
  const raw = String(draft.value).trim()
  const parsed = PracticeGoalSchema.nullable().safeParse(raw === '' ? null : Number(raw))
  if (!parsed.success) {
    error.value = parsed.error.issues[0]?.message ?? 'Meta inválida'
    return
  }
  preferences.update({
    practiceGoals: { ...preferences.prefs.practiceGoals, [props.kind]: parsed.data },
  })
  open.value = false
  toast.show({ text: parsed.data === null ? 'Meta removida.' : 'Meta salva.' })
}
</script>

<template>
  <div role="group" :aria-labelledby="`meta-${kind}`" class="space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0 space-y-1">
        <h3 :id="`meta-${kind}`" class="font-semibold">{{ KIND_LABEL[kind] }}</h3>
        <p class="text-sm">{{ goalText(weeks.at(-1)?.minutes ?? 0, goal) }}</p>
      </div>
      <Button
        variant="outline"
        size="sm"
        :aria-label="`${goal === null ? 'Definir' : 'Mudar'} meta de ${KIND_LABEL[kind]}`"
        @click="write"
        >{{ goal === null ? 'Definir meta' : 'Mudar meta' }}</Button
      >
    </div>

    <!-- Sem meta nem minutos, oito barras vazias só alongariam a tela. -->
    <p v-if="isEmpty" class="text-sm text-muted-foreground">
      Nenhum minuto nas últimas {{ weeks.length }} semanas.
    </p>
    <div v-else class="space-y-2">
      <h4 :id="`meta-${kind}-semanas`" class="text-sm font-medium">Minutos por semana</h4>
      <ol :aria-labelledby="`meta-${kind}-semanas`" class="space-y-2 text-sm">
        <li
          v-for="week in weeks"
          :key="week.from"
          class="grid grid-cols-[6.5rem_1fr_5.5rem] items-center gap-2 tabular-nums"
        >
          <span>{{ shortDate(week.from) }} a {{ shortDate(week.to) }}</span>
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
          <span class="flex items-center justify-end gap-1">
            <Check
              v-if="goal !== null && week.minutes >= goal"
              class="size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span
              >{{ week.minutes }} min<span
                v-if="goal !== null && week.minutes >= goal"
                class="sr-only"
                >, meta cumprida</span
              ></span
            >
          </span>
        </li>
      </ol>
      <p v-if="goal !== null" class="text-xs text-muted-foreground">
        A linha vertical marca a meta atual, de {{ goal }} min, também nas semanas passadas. O visto
        marca a meta cumprida.
      </p>
    </div>

    <FormSheet
      :open="open"
      :title="`Meta de ${KIND_LABEL[kind]}`"
      submit-label="Salvar meta"
      :dirty="dirty"
      :error="error"
      @dismiss="dismiss"
      @submit="save"
    >
      <div class="space-y-1">
        <label :for="`meta-${kind}-minutos`" class="text-sm font-medium">
          Meta por semana, em minutos
        </label>
        <input
          :id="`meta-${kind}-minutos`"
          v-model="draft"
          type="number"
          inputmode="numeric"
          min="1"
          :max="PRACTICE_GOAL_MAX"
          step="1"
          placeholder="Sem meta"
          :class="fieldClass"
        />
        <p class="text-xs text-muted-foreground">Deixe vazio para ficar sem meta.</p>
      </div>
    </FormSheet>
  </div>
</template>
