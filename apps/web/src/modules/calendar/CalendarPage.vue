<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { CalendarClock, Flag, Plus, RefreshCw } from 'lucide-vue-next'
import { TITLE_MAX, type Task } from '@lifeos/contracts'
import { eventsOn, eventTimeText } from '@/core/calendar/external-events'
import { holidaysOn, holidayText, type Holiday } from '@/core/calendar/holidays'
import { useExternalEvents } from '@/core/calendar/useExternalEvents'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useSheet } from '@/core/ui/useSheet'
import { useWorkStore } from '@/core/work/work.store'
import { useWorkspaceData } from '@/core/work/useWorkspaceData'
import { PRIORITY_LABEL, STATUS_LABEL, dueStateOf, todayIn } from '@/core/work/work.logic'
import {
  longDate,
  monthGrid,
  monthOf,
  monthTitle,
  shiftMonth,
  tasksByDate,
  undatedTasks,
  weekdayHeaders,
  type MonthRef,
} from '@/core/work/calendar.logic'
import { formatDateTime } from '@/shared/lib/format'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import PlanningPanel from './PlanningPanel.vue'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'

useWorkspaceData()
const work = useWorkStore()
const preferences = usePreferencesStore()
const spaces = useSpacesStore()
const canEdit = computed(() => spaces.activeSpace?.role !== 'viewer')

const timeZone = computed(() => preferences.prefs.timeZone || 'Europe/Lisbon')
const weekStart = computed(() => preferences.prefs.firstDayOfWeek)
const today = computed(() => todayIn(timeZone.value))

const month = ref<MonthRef>(monthOf(today.value))
const selected = ref<string>(today.value)
const draftTitle = ref('')
const formError = ref<string | null>(null)
const feedback = ref<string | null>(null)

const weeks = computed(() => monthGrid(month.value, weekStart.value))
const headers = computed(() => weekdayHeaders(weekStart.value))
const byDate = computed(() => tasksByDate(work.tasks))
const undated = computed(() => undatedTasks(work.tasks))
const selectedTasks = computed<Task[]>(() => byDate.value.get(selected.value) ?? [])

function countOn(date: string): number {
  return byDate.value.get(date)?.length ?? 0
}

/** Feriados do mês mostrado e do dia escolhido, que pode ser de outro mês. */
const holidays = computed(() => {
  const dates = [...weeks.value.flat(), selected.value].filter((date) => date !== null)
  return new Map(dates.map((date) => [date, holidaysOn(date, preferences.prefs.holidays)]))
})
const holidaysIn = (date: string): Holiday[] => holidays.value.get(date) ?? []
const isDayOff = (date: string): boolean =>
  holidaysIn(date).some((holiday) => holiday.type !== 'facultativo')
const monthHasHoliday = computed(() =>
  weeks.value.flat().some((date) => date !== null && holidaysIn(date).length > 0),
)

/** Calendários externos: o mês mostrado e o do dia escolhido, que pode ser outro. */
const shownMonths = () => [
  `${month.value.year}-${String(month.value.month).padStart(2, '0')}`,
  selected.value.slice(0, 7),
]
const sources = (['google-calendar', 'icloud'] as const).map((provider) =>
  useExternalEvents(provider, shownMonths, () => timeZone.value),
)
const connectedSources = computed(() => sources.filter((source) => source.status.value))
const eventsByDate = computed(() => {
  const dates = [...weeks.value.flat(), selected.value].filter((date) => date !== null)
  return new Map(
    dates.map((date) => [
      date,
      sources
        .map(({ provider, label, events }) => ({
          provider,
          label,
          events: eventsOn(events.value, date, timeZone.value),
        }))
        .filter((source) => source.events.length > 0),
    ]),
  )
})
const externalOn = (date: string) => eventsByDate.value.get(date) ?? []

function dayLabel(date: string): string {
  const count = countOn(date)
  return [
    longDate(date),
    ...holidaysIn(date).map(holidayText),
    ...(count === 0 ? [] : [`${count} ${count === 1 ? 'tarefa' : 'tarefas'}`]),
    ...externalOn(date).map(
      ({ label, events }) =>
        `${events.length} ${events.length === 1 ? 'evento' : 'eventos'} do ${label}`,
    ),
  ].join(', ')
}

function goTo(delta: number): void {
  month.value = shiftMonth(month.value, delta)
}

function goToday(): void {
  month.value = monthOf(today.value)
  selected.value = today.value
}

const daySection = useTemplateRef<HTMLElement>('daySection')
/** Abaixo de 1024 px as tarefas do dia ficam depois do mês: leva até elas. */
async function pick(date: string): Promise<void> {
  selected.value = date
  feedback.value = null
  await nextTick()
  if (!window.matchMedia('(min-width: 1024px)').matches)
    daySection.value?.scrollIntoView({ block: 'nearest' })
}

const { open: sheetOpen, dismiss } = useSheet(() => draftTitle.value.trim() !== '')

function openSheet(): void {
  draftTitle.value = ''
  formError.value = null
  feedback.value = null
  sheetOpen.value = true
}

async function addOnDay(): Promise<void> {
  formError.value = null
  if (!(await work.createTask({ title: draftTitle.value, dueDate: selected.value }))) {
    formError.value = work.actionError
    return
  }
  sheetOpen.value = false
  feedback.value = `Tarefa criada em ${longDate(selected.value)}.`
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Calendário"
      description="Tarefas pelo prazo. Escolha um dia para ver e criar tarefas nele."
    />

    <p v-if="work.error" role="alert" class="text-sm text-destructive">{{ work.error }}</p>
    <Skeleton v-if="!work.ready && !work.error" label="Carregando o calendário…" />

    <div v-else class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-labelledby="mes-titulo" :class="sectionClass" class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="mes-titulo" :class="sectionTitleClass">
            <span class="inline-block first-letter:uppercase">{{ monthTitle(month) }}</span>
          </h2>
          <div class="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" aria-label="Mês anterior" @click="goTo(-1)"
              >‹</Button
            >
            <Button variant="outline" size="sm" @click="goToday">Hoje</Button>
            <Button variant="outline" size="sm" aria-label="Próximo mês" @click="goTo(1)">›</Button>
          </div>
        </div>

        <table
          class="w-full table-fixed border-separate border-spacing-1"
          aria-labelledby="mes-titulo"
        >
          <thead>
            <tr>
              <th
                v-for="name in headers"
                :key="name"
                scope="col"
                class="pb-1 text-center text-xs font-medium capitalize text-muted-foreground"
              >
                {{ name }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(week, weekIndex) in weeks" :key="weekIndex">
              <td v-for="(cell, cellIndex) in week" :key="cellIndex" class="p-0 align-top">
                <button
                  v-if="cell"
                  type="button"
                  :data-date="cell"
                  :aria-label="dayLabel(cell)"
                  :aria-pressed="cell === selected"
                  class="flex h-14 w-full flex-col items-start justify-between rounded-md border p-1.5 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring md:h-20"
                  :class="[
                    cell === selected ? 'border-primary bg-accent' : 'border-border hover:bg-muted',
                    cell === today ? 'font-semibold text-primary' : '',
                  ]"
                  @click="pick(cell)"
                >
                  <span class="flex w-full items-center justify-between gap-1">
                    {{ Number(cell.slice(8)) }}
                    <Flag
                      v-if="holidaysIn(cell).length > 0"
                      class="size-3 shrink-0 text-foreground"
                      :class="isDayOff(cell) ? 'fill-current' : ''"
                      aria-hidden="true"
                    />
                  </span>
                  <span class="flex w-full items-center justify-between gap-1">
                    <span
                      v-if="countOn(cell) > 0"
                      class="rounded-sm bg-primary/10 px-1 text-xs text-primary"
                    >
                      {{ countOn(cell) }}
                    </span>
                    <CalendarClock
                      v-if="externalOn(cell).length > 0"
                      class="ml-auto size-3 shrink-0 text-foreground"
                      aria-hidden="true"
                    />
                  </span>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
        <p
          v-if="monthHasHoliday"
          class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground"
        >
          <span class="inline-flex items-center gap-1">
            <Flag class="size-3 fill-current" aria-hidden="true" />Feriado
          </span>
          <span class="inline-flex items-center gap-1">
            <Flag class="size-3" aria-hidden="true" />Ponto facultativo
          </span>
        </p>
        <div
          v-for="source in connectedSources"
          :key="source.provider"
          class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"
        >
          <span class="inline-flex items-center gap-1">
            <CalendarClock class="size-3" aria-hidden="true" />{{ source.label }}
          </span>
          <span v-if="source.status.value?.lastSuccessAt">
            Atualizado em {{ formatDateTime(source.status.value.lastSuccessAt, timeZone) }}
          </span>
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`Atualizar ${source.label}`"
            :busy="source.syncing.value"
            @click="source.sync"
          >
            <RefreshCw class="size-3" aria-hidden="true" />
            Atualizar
          </Button>
          <p v-if="source.problem.value" role="alert" class="w-full text-destructive">
            {{ source.problem.value }}
            <RouterLink
              to="/configuracoes?grupo=conexoes"
              class="underline underline-offset-4 pointer-coarse:py-2"
              >Ver conexão</RouterLink
            >
          </p>
        </div>
      </section>

      <aside aria-label="Tarefas do dia e sem prazo" class="space-y-6">
        <section
          ref="daySection"
          aria-labelledby="dia-titulo-secao"
          :class="sectionClass"
          class="space-y-3"
        >
          <h2 id="dia-titulo-secao" :class="sectionTitleClass">{{ longDate(selected) }}</h2>
          <ul v-if="holidaysIn(selected).length" aria-label="Feriados do dia" class="text-sm">
            <li v-for="holiday in holidaysIn(selected)" :key="holidayText(holiday)">
              {{ holidayText(holiday) }}
            </li>
          </ul>

          <ul v-if="selectedTasks.length" :class="ruledListClass" class="text-sm">
            <li v-for="task in selectedTasks" :key="task.id" class="space-y-1 py-2">
              <RouterLink
                :to="{ path: '/tarefas', query: { tarefa: task.id } }"
                class="block break-words font-medium underline-offset-4 hover:underline pointer-coarse:py-2"
                :class="task.status === 'done' ? 'line-through text-muted-foreground' : ''"
              >
                {{ task.title }}
              </RouterLink>
              <p class="text-xs text-muted-foreground">
                {{ STATUS_LABEL[task.status] }} · {{ PRIORITY_LABEL[task.priority] }}
                <span v-if="dueStateOf(task, today) === 'overdue'" class="text-destructive"
                  >· Atrasada</span
                >
              </p>
            </li>
          </ul>
          <p v-else :class="emptyClass">Nenhuma tarefa neste dia.</p>

          <div v-for="source in externalOn(selected)" :key="source.provider" class="space-y-1">
            <h3 :id="`dia-${source.provider}`" class="text-sm font-medium">{{ source.label }}</h3>
            <ul :aria-labelledby="`dia-${source.provider}`" :class="ruledListClass" class="text-sm">
              <li v-for="event in source.events" :key="event.id" class="py-2">
                <p class="break-words font-medium">{{ event.title }}</p>
                <p class="text-xs text-muted-foreground">
                  {{ eventTimeText(event, selected, timeZone) }}
                </p>
              </li>
            </ul>
          </div>

          <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>
          <Button v-if="canEdit" variant="outline" size="sm" @click="openSheet">
            <Plus class="size-4" aria-hidden="true" />
            Nova tarefa neste dia
          </Button>
        </section>

        <section aria-labelledby="sem-prazo" :class="sectionClass" class="space-y-2">
          <h2 id="sem-prazo" :class="sectionTitleClass">Sem prazo ({{ undated.length }})</h2>
          <ul v-if="undated.length" class="space-y-1 text-sm">
            <li v-for="task in undated.slice(0, 8)" :key="task.id">
              <RouterLink
                :to="{ path: '/tarefas', query: { tarefa: task.id } }"
                class="block truncate underline-offset-4 hover:underline pointer-coarse:py-2"
              >
                {{ task.title }}
              </RouterLink>
            </li>
          </ul>
          <p v-else :class="emptyClass">Todas as tarefas ativas têm prazo.</p>
        </section>
      </aside>
    </div>

    <!-- Só com o mês na tela: antes, ele descia de repente quando as tarefas chegavam. -->
    <PlanningPanel v-if="work.ready || work.error" />

    <FormSheet
      :open="sheetOpen"
      title="Nova tarefa"
      submit-label="Adicionar neste dia"
      :dirty="draftTitle.trim() !== ''"
      :busy="work.isBusy"
      :disabled="!work.ready"
      :error="formError"
      @dismiss="dismiss"
      @submit="addOnDay"
    >
      <p class="text-sm text-muted-foreground">Prazo: {{ longDate(selected) }}</p>
      <div class="space-y-1">
        <label for="dia-titulo" class="text-sm font-medium">Título</label>
        <input
          id="dia-titulo"
          v-model="draftTitle"
          :maxlength="TITLE_MAX"
          autocomplete="off"
          :class="fieldClass"
        />
      </div>
    </FormSheet>
  </div>
</template>
