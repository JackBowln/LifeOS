<script setup lang="ts">
import { computed, reactive, ref, useTemplateRef } from 'vue'
import { Archive, Plus, Trash2 } from 'lucide-vue-next'
import type { Habit } from '@lifeos/contracts'
import { HABIT_REMINDER_RULE } from '@/core/automations/alert-rules'
import { useHabitsStore } from '@/core/habits/habits.store'
import { useHabitsData } from '@/core/habits/useHabitsData'
import {
  KIND_LABEL,
  ROUTINE_LABEL,
  WEEKDAY_SHORT,
  completionRate,
  currentStreak,
  dayState,
  groupByRoutine,
  habitsFor,
  isDone,
  lastDays,
  progressText,
  type DayState,
} from '@/core/habits/habits.logic'
import { byUpdatedDesc } from '@/core/organization/organization.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { env } from '@/core/config/env'
import { todayIn } from '@/core/work/work.logic'
import { useToastStore } from '@/core/ui/toast.store'
import HabitEvolution from './HabitEvolution.vue'
import HabitSheet from './HabitSheet.vue'
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'

/**
 * Hábitos pessoais (ADR-045). Dia fora da programação é folga; pausa planejada não quebra a
 * sequência nem entra na taxa. "Hoje" usa o fuso de preferência.
 */
useHabitsData()
const habits = useHabitsStore()
const toast = useToastStore()
const preferences = usePreferencesStore()
const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)
const today = computed(() => todayIn(timeZone.value))

const GRID_DAYS = 14
const grid = computed(() => lastDays(today.value, GRID_DAYS))

const DAY_LABEL: Record<DayState, string> = {
  feito: 'feito',
  parcial: 'parcial',
  falhou: 'não feito',
  pendente: 'pendente',
  pausa: 'pausado',
  folga: 'folga',
  fora: 'antes da criação',
}

const DAY_CLASS: Record<DayState, string> = {
  feito: 'bg-primary',
  parcial: 'bg-primary/40',
  falhou: 'bg-destructive/60',
  pendente: 'border border-dashed border-border',
  pausa: 'bg-muted-foreground/30',
  folga: 'bg-muted',
  fora: 'border border-border',
}

const VIEW_LABEL = { active: 'Ativos', archived: 'Arquivados', deleted: 'Lixeira' } as const
type View = keyof typeof VIEW_LABEL
const view = ref<View>('active')

const sheet = useTemplateRef('sheet')
const feedback = ref<string | null>(null)
const amounts = reactive<Record<string, string>>({})

const visible = computed(() =>
  byUpdatedDesc(habits.habits.filter((habit) => habit.state === view.value)),
)

/** Hábitos ativos que valem hoje, na ordem em que foram criados ou alterados. */
const todayList = computed(() => habitsFor(habits.habits, today.value))
const todayGroups = computed(() =>
  groupByRoutine(todayList.value).map((group) => ({
    ...group,
    done: group.habits.filter((habit) => isDone(habit, todayCheckin(habit))).length,
  })),
)

/** Hábitos com histórico para mostrar: ativos primeiro, depois os arquivados. */
const evolutionList = computed(() => [
  ...byUpdatedDesc(habits.habits.filter((habit) => habit.state === 'active')),
  ...byUpdatedDesc(habits.habits.filter((habit) => habit.state === 'archived')),
])

const remindersOn = computed(
  () => !preferences.prefs.disabledAlertRules.includes(HABIT_REMINDER_RULE),
)

function setReminders(on: boolean): void {
  const others = preferences.prefs.disabledAlertRules.filter((id) => id !== HABIT_REMINDER_RULE)
  preferences.update({ disabledAlertRules: on ? others : [...others, HABIT_REMINDER_RULE] })
}

function todayCheckin(habit: Habit) {
  return habits.checkinsOf(habit.id).get(today.value)
}

function isPaused(habit: Habit): boolean {
  return todayCheckin(habit)?.status === 'pausa'
}

function startOf(habit: Habit): string {
  return todayIn(timeZone.value, new Date(habit.createdAt))
}

function streakText(habit: Habit): string {
  const days = currentStreak(habit, habits.checkinsOf(habit.id), today.value, startOf(habit))
  return `${days} ${days === 1 ? 'dia' : 'dias'}`
}

/** Taxa de cumprimento desde a criação do hábito, limitada aos últimos 14 dias. */
function rateText(habit: Habit): string {
  const startDate = startOf(habit)
  const rate = completionRate(habit, habits.checkinsOf(habit.id), {
    today: today.value,
    startDate,
    days: GRID_DAYS,
  })
  if (rate.rate === null) return 'sem dias no período'
  return `${rate.rate}% (${rate.done} de ${rate.scheduled} dias)`
}

function stateOf(habit: Habit, date: string): DayState {
  const checkin = habits.checkinsOf(habit.id).get(date)
  return dayState(habit, checkin, date, today.value, startOf(habit))
}

function dayName(date: string): string {
  return `${date.slice(8)}/${date.slice(5, 7)}`
}

function weekdaysText(habit: Habit): string {
  return habit.weekdays.map((day) => WEEKDAY_SHORT[day]).join(', ')
}

function routineText(habit: Habit): string {
  return [
    habit.routine ? ROUTINE_LABEL[habit.routine] : '',
    habit.reminderTime ? `lembrete às ${habit.reminderTime}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

function targetText(habit: Habit): string {
  return `meta ${habit.target}${habit.unit ? ` ${habit.unit}` : ''}`
}

async function record(habit: Habit, status: 'feito' | 'pausa', value = 0): Promise<void> {
  feedback.value = null
  habits.clearActionError()
  const ok = await habits.recordCheckin(habit, { date: today.value, status, value })
  if (ok) {
    feedback.value =
      status === 'pausa' ? `${habit.name}: dia de pausa registrado.` : `${habit.name}: registrado.`
  }
}

async function recordAmount(habit: Habit): Promise<void> {
  feedback.value = null
  habits.clearActionError()
  // v-model em input type="number" entrega número (ou vazio), então convertemos antes de aparar.
  const raw = String(amounts[habit.id] ?? '').trim()
  const value = Number(raw)
  if (raw === '' || Number.isNaN(value)) {
    habits.reportActionError('Informe um valor para registrar.')
    return
  }
  const ok = await habits.recordCheckin(habit, { date: today.value, status: 'feito', value })
  if (ok) {
    feedback.value = `${habit.name}: ${progressText(habit, todayCheckin(habit))}.`
    // Limpa só se o campo ainda tiver o valor salvo: a pessoa pode ter digitado outro enquanto salvava.
    if (String(amounts[habit.id] ?? '').trim() === raw) amounts[habit.id] = ''
  }
}

async function undo(habit: Habit): Promise<void> {
  feedback.value = null
  habits.clearActionError()
  const ok = await habits.removeCheckin(habit, today.value)
  if (ok) feedback.value = `${habit.name}: registro de hoje removido.`
}

const menuOf = (habit: Habit) => [
  ...(habit.state === 'active'
    ? [{ label: 'Arquivar', icon: Archive, run: () => changeState(habit, 'archived') }]
    : []),
  { label: 'Enviar para a lixeira', icon: Trash2, run: () => changeState(habit, 'deleted') },
]

async function changeState(habit: Habit, state: 'active' | 'archived' | 'deleted'): Promise<void> {
  feedback.value = null
  const ok =
    state === 'deleted'
      ? await toast.removeWithUndo(habit, {
          store: habits,
          list: () => habits.habits,
          remove: () => habits.setHabitState(habit, 'deleted'),
          restore: (latest) => habits.setHabitState(latest, habit.state),
          removed: `${habit.name} foi para a lixeira.`,
          restored: `${habit.name} voltou da lixeira.`,
        })
      : await habits.setHabitState(habit, state)
  if (ok && state !== 'deleted')
    toast.show({
      text:
        state === 'archived'
          ? `${habit.name} foi arquivado.`
          : `${habit.name} voltou para os ativos.`,
    })
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Hábitos"
      description="Hábitos diários, numéricos ou por duração. Dias fora da programação e pausas planejadas não quebram a sequência."
    >
      <template #actions>
        <Button size="sm" :disabled="!habits.ready" @click="sheet?.open()">
          <Plus class="size-4" aria-hidden="true" />Novo hábito
        </Button>
      </template>
    </PageHeader>

    <p v-if="habits.error" role="alert" class="text-sm text-destructive">{{ habits.error }}</p>
    <p v-if="habits.actionError" role="alert" class="text-sm text-destructive">
      {{ habits.actionError }}
    </p>
    <p v-if="feedback" role="status" class="text-sm text-muted-foreground">{{ feedback }}</p>

    <section aria-labelledby="habitos-hoje" :class="sectionClass" class="space-y-3">
      <h2 id="habitos-hoje" :class="sectionTitleClass">Hoje ({{ todayList.length }})</h2>
      <Skeleton v-if="!habits.loaded && !habits.error" label="Carregando hábitos…" />
      <p v-else-if="todayList.length === 0" :class="emptyClass">
        Nenhum hábito programado para hoje.
      </p>
      <section
        v-for="group in todayList.length ? todayGroups : []"
        :key="group.title"
        :aria-label="group.title"
        class="space-y-2"
      >
        <h3 class="flex justify-between gap-2 text-sm font-semibold">
          <span>{{ group.title }}</span>
          <span class="font-normal text-muted-foreground"
            >{{ group.done }} de {{ group.habits.length }} feitos</span
          >
        </h3>
        <ul class="grid gap-x-8 md:grid-cols-2">
          <li
            v-for="habit in group.habits"
            :key="habit.id"
            class="space-y-3 border-t border-border py-4"
          >
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <p class="min-w-0 truncate font-medium">{{ habit.name }}</p>
              <p class="text-xs text-muted-foreground">Sequência: {{ streakText(habit) }}</p>
            </div>
            <p class="text-sm text-muted-foreground">
              {{ progressText(habit, todayCheckin(habit)) }}
            </p>

            <div v-if="habit.kind !== 'binary' && !isPaused(habit)" class="flex items-end gap-2">
              <div class="space-y-1">
                <label :for="`valor-${habit.id}`" class="text-sm font-medium">
                  Valor de hoje{{ habit.unit ? ` (${habit.unit})` : '' }}
                </label>
                <input
                  :id="`valor-${habit.id}`"
                  v-model="amounts[habit.id]"
                  type="number"
                  min="0"
                  step="any"
                  :class="fieldClass"
                  class="w-32"
                />
              </div>
              <Button
                size="sm"
                :aria-label="`Registrar valor de hoje para ${habit.name}`"
                :busy="habits.isBusy"
                :disabled="!habits.ready"
                @click="recordAmount(habit)"
              >
                Registrar
              </Button>
            </div>

            <div class="flex flex-wrap gap-2">
              <Button
                v-if="habit.kind === 'binary' && !todayCheckin(habit)"
                size="sm"
                :aria-label="`Marcar ${habit.name} como feito hoje`"
                :disabled="habits.isBusy || !habits.ready"
                @click="record(habit, 'feito', 1)"
              >
                Marcar como feito
              </Button>
              <Button
                v-if="!todayCheckin(habit)"
                variant="ghost"
                size="sm"
                :aria-label="`Pausar ${habit.name} hoje`"
                :disabled="habits.isBusy || !habits.ready"
                @click="record(habit, 'pausa')"
              >
                Pausar hoje
              </Button>
              <Button
                v-if="todayCheckin(habit) && !isPaused(habit)"
                variant="outline"
                size="sm"
                :aria-label="`Desfazer registro de hoje de ${habit.name}`"
                :disabled="habits.isBusy || !habits.ready"
                @click="undo(habit)"
              >
                Desfazer
              </Button>
              <Button
                v-if="isPaused(habit)"
                variant="outline"
                size="sm"
                :aria-label="`Retomar ${habit.name} hoje`"
                :disabled="habits.isBusy || !habits.ready"
                @click="undo(habit)"
              >
                Retomar
              </Button>
            </div>
          </li>
        </ul>
      </section>
    </section>

    <section aria-labelledby="habitos-lista" :class="sectionClass" class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="habitos-lista" :class="sectionTitleClass">
          {{ VIEW_LABEL[view] }} ({{ visible.length }})
        </h2>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Mostrar">
          <Button
            v-for="option in Object.keys(VIEW_LABEL) as View[]"
            :key="option"
            :variant="view === option ? 'default' : 'ghost'"
            size="sm"
            :aria-pressed="view === option"
            @click="view = option"
          >
            {{ VIEW_LABEL[option] }}
          </Button>
        </div>
      </div>

      <Skeleton v-if="!habits.loaded && !habits.error" label="Carregando a lista de hábitos…" />
      <p v-else-if="visible.length === 0" :class="emptyClass">
        {{
          view === 'active'
            ? 'Nenhum hábito ativo. Toque em Novo hábito para criar o primeiro.'
            : 'Nada por aqui.'
        }}
      </p>
      <ul v-else :class="ruledListClass">
        <li v-for="habit in visible" :key="habit.id" class="space-y-3 px-3 py-4">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <p class="min-w-0 truncate font-medium">{{ habit.name }}</p>
            <span class="text-xs text-muted-foreground">
              {{ KIND_LABEL[habit.kind]
              }}<template v-if="habit.kind !== 'binary'"> · {{ targetText(habit) }}</template>
            </span>
          </div>
          <p class="text-xs text-muted-foreground">Dias: {{ weekdaysText(habit) }}</p>
          <p v-if="routineText(habit)" class="text-xs text-muted-foreground">
            {{ routineText(habit) }}
          </p>
          <p class="text-sm">Sequência: {{ streakText(habit) }} · Taxa: {{ rateText(habit) }}</p>

          <ol
            class="flex flex-wrap gap-1"
            :aria-label="`Últimos ${GRID_DAYS} dias de ${habit.name}`"
          >
            <li
              v-for="date in grid"
              :key="date"
              class="size-4 rounded-sm"
              :class="DAY_CLASS[stateOf(habit, date)]"
              :title="`${dayName(date)}: ${DAY_LABEL[stateOf(habit, date)]}`"
            >
              <span class="sr-only"
                >{{ dayName(date) }}: {{ DAY_LABEL[stateOf(habit, date)] }}</span
              >
            </li>
          </ol>

          <div class="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              :aria-label="`Editar hábito ${habit.name}`"
              :disabled="habits.isBusy || !habits.ready"
              @click="sheet?.open(habit)"
            >
              Editar
            </Button>
            <Button
              v-if="view === 'archived'"
              variant="outline"
              size="sm"
              :aria-label="`Reativar hábito ${habit.name}`"
              :disabled="habits.isBusy || !habits.ready"
              @click="changeState(habit, 'active')"
            >
              Reativar
            </Button>
            <ActionMenu
              v-if="view !== 'deleted'"
              :label="`Mais ações de ${habit.name}`"
              :disabled="habits.isBusy || !habits.ready"
              :items="menuOf(habit)"
            />
            <Button
              v-else
              variant="outline"
              size="sm"
              :aria-label="`Restaurar hábito ${habit.name}`"
              :disabled="habits.isBusy || !habits.ready"
              @click="changeState(habit, 'active')"
            >
              Restaurar
            </Button>
          </div>
        </li>
      </ul>
      <label class="flex items-center gap-2 border-t border-border pt-4 text-sm">
        <input
          type="checkbox"
          :checked="remindersOn"
          @change="setReminders(($event.target as HTMLInputElement).checked)"
        />
        Mostrar lembretes de hábitos
      </label>
    </section>

    <section
      v-if="habits.loaded && evolutionList.length"
      aria-labelledby="habitos-evolucao"
      :class="sectionClass"
      class="space-y-4"
    >
      <h2 id="habitos-evolucao" :class="sectionTitleClass">Evolução</h2>
      <HabitEvolution :options="evolutionList" :today="today" :start-of="startOf" />
    </section>

    <HabitSheet ref="sheet" />
  </div>
</template>
