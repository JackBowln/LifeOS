<script setup lang="ts">
import { computed, ref } from 'vue'
import { TITLE_MAX, type Task } from '@lifeos/contracts'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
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
import PageHeader from '@/shared/ui/PageHeader.vue'
import PlanningPanel from './PlanningPanel.vue'
import Button from '@/shared/ui/Button.vue'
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

function dayLabel(date: string): string {
  const count = countOn(date)
  if (count === 0) return longDate(date)
  return `${longDate(date)}, ${count} ${count === 1 ? 'tarefa' : 'tarefas'}`
}

function goTo(delta: number): void {
  month.value = shiftMonth(month.value, delta)
}

function goToday(): void {
  month.value = monthOf(today.value)
  selected.value = today.value
}

async function addOnDay(): Promise<void> {
  feedback.value = null
  formError.value = null
  const ok = await work.createTask({ title: draftTitle.value, dueDate: selected.value })
  if (ok) {
    draftTitle.value = ''
    feedback.value = `Tarefa criada em ${longDate(selected.value)}.`
  } else {
    formError.value = work.actionError
  }
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Calendário"
      description="Tarefas pelo prazo. Escolha um dia para ver e criar tarefas nele."
    />

    <p v-if="work.error" role="alert" class="text-sm text-destructive">{{ work.error }}</p>
    <p v-else-if="!work.ready" role="status" class="text-sm text-muted-foreground">
      Preparando seu espaço…
    </p>

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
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
                  @click="selected = cell"
                >
                  <span>{{ Number(cell.slice(8)) }}</span>
                  <span
                    v-if="countOn(cell) > 0"
                    class="rounded-sm bg-primary/10 px-1 text-xs text-primary"
                  >
                    {{ countOn(cell) }}
                  </span>
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <aside aria-label="Tarefas do dia e sem prazo" class="space-y-6">
        <section aria-labelledby="dia-titulo-secao" :class="sectionClass" class="space-y-3">
          <h2 id="dia-titulo-secao" :class="sectionTitleClass">{{ longDate(selected) }}</h2>

          <ul v-if="selectedTasks.length" :class="ruledListClass" class="text-sm">
            <li v-for="task in selectedTasks" :key="task.id" class="space-y-1 py-2">
              <p
                class="break-words font-medium"
                :class="task.status === 'done' ? 'line-through opacity-70' : ''"
              >
                {{ task.title }}
              </p>
              <p class="text-xs text-muted-foreground">
                {{ STATUS_LABEL[task.status] }} · {{ PRIORITY_LABEL[task.priority] }}
                <span v-if="dueStateOf(task, today) === 'overdue'" class="text-destructive"
                  >· Atrasada</span
                >
              </p>
            </li>
          </ul>
          <p v-else :class="emptyClass">Nenhuma tarefa neste dia.</p>

          <form class="space-y-2 border-t border-border pt-3" novalidate @submit.prevent="addOnDay">
            <label for="dia-titulo" class="text-sm font-medium">Nova tarefa neste dia</label>
            <input
              id="dia-titulo"
              v-model="draftTitle"
              :maxlength="TITLE_MAX"
              :class="fieldClass"
            />
            <Button type="submit" size="sm" :busy="work.isBusy" :disabled="!work.ready"
              >Adicionar neste dia</Button
            >
            <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
            <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>
          </form>
        </section>

        <section aria-labelledby="sem-prazo" :class="sectionClass" class="space-y-2">
          <h2 id="sem-prazo" :class="sectionTitleClass">Sem prazo ({{ undated.length }})</h2>
          <ul v-if="undated.length" class="space-y-1 text-sm">
            <li v-for="task in undated.slice(0, 8)" :key="task.id" class="truncate">
              {{ task.title }}
            </li>
          </ul>
          <p v-else :class="emptyClass">Todas as tarefas ativas têm prazo.</p>
        </section>
      </aside>
    </div>

    <PlanningPanel />
  </div>
</template>
