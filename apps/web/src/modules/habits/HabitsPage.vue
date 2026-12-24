<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  HABIT_KINDS,
  HABIT_ROUTINES,
  type Habit,
  type HabitKind,
  type HabitRoutine,
} from '@lifeos/contracts'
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

const selectedId = ref<string | null>(null)
const feedback = ref<string | null>(null)
const amounts = reactive<Record<string, string>>({})

const name = ref('')
const kind = ref<HabitKind>('binary')
const unit = ref('')
const target = ref('1')
const weekdays = ref<number[]>([1, 2, 3, 4, 5])
const routine = ref<HabitRoutine | ''>('')
const reminderTime = ref('')

const selected = computed(
  () => habits.habits.find((habit) => habit.id === selectedId.value) ?? null,
)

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

function open(habit: Habit): void {
  selectedId.value = habit.id
  name.value = habit.name
  kind.value = habit.kind
  unit.value = habit.unit
  target.value = String(habit.target)
  weekdays.value = [...habit.weekdays]
  routine.value = habit.routine ?? ''
  reminderTime.value = habit.reminderTime ?? ''
  feedback.value = null
  habits.clearActionError()
}

function reset(): void {
  selectedId.value = null
  name.value = ''
  kind.value = 'binary'
  unit.value = ''
  target.value = '1'
  weekdays.value = [1, 2, 3, 4, 5]
  routine.value = ''
  reminderTime.value = ''
  habits.clearActionError()
}

function draft() {
  const numeric = kind.value !== 'binary'
  return {
    name: name.value,
    kind: kind.value,
    unit: numeric ? unit.value : '',
    target: numeric ? Number(target.value) : 1,
    weekdays: weekdays.value,
    routine: routine.value || null,
    reminderTime: reminderTime.value || null,
  }
}

async function save(): Promise<void> {
  feedback.value = null
  habits.clearActionError()
  const current = selected.value
  const input = draft()
  const ok = current ? await habits.updateHabit(current, input) : await habits.createHabit(input)
  if (ok) {
    feedback.value = current ? 'Hábito salvo.' : 'Hábito criado.'
    if (!current) reset()
  }
}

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
  if (ok) {
    if (state !== 'deleted')
      feedback.value =
        state === 'archived'
          ? `${habit.name} foi arquivado.`
          : `${habit.name} voltou para os ativos.`
    if (selectedId.value === habit.id) reset()
  }
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Hábitos"
      description="Hábitos diários, numéricos ou por duração. Dias fora da programação e pausas planejadas não quebram a sequência."
    />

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

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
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
              ? 'Nenhum hábito ativo. Cadastre o primeiro ao lado.'
              : 'Nada por aqui.'
          }}
        </p>
        <ul v-else :class="ruledListClass">
          <li
            v-for="habit in visible"
            :key="habit.id"
            class="space-y-3 px-3 py-4"
            :class="selectedId === habit.id ? 'bg-accent text-accent-foreground' : ''"
          >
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
                @click="open(habit)"
              >
                Editar
              </Button>
              <Button
                v-if="view === 'active'"
                variant="ghost"
                size="sm"
                :aria-label="`Arquivar hábito ${habit.name}`"
                :disabled="habits.isBusy || !habits.ready"
                @click="changeState(habit, 'archived')"
              >
                Arquivar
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
              <Button
                v-if="view !== 'deleted'"
                variant="ghost"
                size="sm"
                :aria-label="`Enviar hábito para a lixeira: ${habit.name}`"
                :disabled="habits.isBusy || !habits.ready"
                @click="changeState(habit, 'deleted')"
              >
                Lixeira
              </Button>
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
      </section>

      <section aria-labelledby="habitos-editor" :class="sectionClass" class="space-y-4">
        <h2 id="habitos-editor" :class="sectionTitleClass">
          {{ selected ? 'Editar hábito' : 'Novo hábito' }}
        </h2>
        <form class="grid gap-3" novalidate @submit.prevent="save">
          <div class="space-y-1">
            <label for="habito-nome" class="text-sm font-medium">Nome</label>
            <input
              id="habito-nome"
              v-model="name"
              type="text"
              :class="fieldClass"
              maxlength="120"
              placeholder="Ex.: Ler, Meditar, Caminhar"
            />
          </div>

          <div class="space-y-1">
            <label for="habito-tipo" class="text-sm font-medium">Tipo</label>
            <select id="habito-tipo" v-model="kind" :class="fieldClass">
              <option v-for="option in HABIT_KINDS" :key="option" :value="option">
                {{ KIND_LABEL[option] }}
              </option>
            </select>
          </div>

          <div v-if="kind !== 'binary'" class="grid gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <label for="habito-meta" class="text-sm font-medium">Meta</label>
              <input
                id="habito-meta"
                v-model="target"
                type="number"
                min="0"
                step="any"
                :class="fieldClass"
              />
            </div>
            <div class="space-y-1">
              <label for="habito-unidade" class="text-sm font-medium">Unidade</label>
              <input
                id="habito-unidade"
                v-model="unit"
                type="text"
                maxlength="20"
                :class="fieldClass"
                placeholder="Ex.: páginas, min"
              />
            </div>
          </div>

          <fieldset class="space-y-2">
            <legend class="text-sm font-medium">Dias da semana</legend>
            <div class="flex flex-wrap gap-3">
              <label
                v-for="(label, day) in WEEKDAY_SHORT"
                :key="day"
                class="flex items-center gap-1 text-sm"
              >
                <input v-model="weekdays" type="checkbox" :value="day" />
                {{ label }}
              </label>
            </div>
            <p class="text-xs text-muted-foreground">
              Dias não marcados são folga: não contam nem quebram a sequência.
            </p>
          </fieldset>

          <div class="grid gap-3 sm:grid-cols-2">
            <div class="space-y-1">
              <label for="habito-rotina" class="text-sm font-medium">Rotina</label>
              <select id="habito-rotina" v-model="routine" :class="fieldClass">
                <option value="">Nenhuma</option>
                <option v-for="option in HABIT_ROUTINES" :key="option" :value="option">
                  {{ ROUTINE_LABEL[option] }}
                </option>
              </select>
            </div>
            <div class="space-y-1">
              <label for="habito-lembrete" class="text-sm font-medium">Lembrete (opcional)</label>
              <input
                id="habito-lembrete"
                v-model="reminderTime"
                type="time"
                :class="fieldClass"
                aria-describedby="habito-lembrete-ajuda"
              />
            </div>
            <p id="habito-lembrete-ajuda" class="text-xs text-muted-foreground sm:col-span-2">
              O lembrete aparece dentro do LifeOS, com o app aberto. Deixe o horário vazio para não
              ser lembrado deste hábito.
            </p>
          </div>

          <div class="flex flex-wrap gap-2">
            <Button type="submit" :busy="habits.isBusy" :disabled="!habits.ready">
              {{ selected ? 'Salvar hábito' : 'Criar hábito' }}
            </Button>
            <Button variant="ghost" type="button" @click="reset">Novo hábito</Button>
          </div>
        </form>

        <label class="flex items-center gap-2 border-t border-border pt-4 text-sm">
          <input
            type="checkbox"
            :checked="remindersOn"
            @change="setReminders(($event.target as HTMLInputElement).checked)"
          />
          Mostrar lembretes de hábitos
        </label>
      </section>
    </div>

    <section
      v-if="habits.loaded && evolutionList.length"
      aria-labelledby="habitos-evolucao"
      :class="sectionClass"
      class="space-y-4"
    >
      <h2 id="habitos-evolucao" :class="sectionTitleClass">Evolução</h2>
      <HabitEvolution :options="evolutionList" :today="today" :start-of="startOf" />
    </section>
  </div>
</template>
