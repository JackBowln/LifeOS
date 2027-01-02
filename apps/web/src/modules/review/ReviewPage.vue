<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { CheckSquare, Repeat, Timer, Wallet } from 'lucide-vue-next'
import { env } from '@/core/config/env'
import { summaryBetween } from '@/core/finance/finance.logic'
import { useFinanceStore } from '@/core/finance/finance.store'
import { useFinanceData } from '@/core/finance/useFinanceData'
import { focusBetween, formatMinutes } from '@/core/focus/focus.logic'
import { useFocusStore } from '@/core/focus/focus.store'
import { useFocusData } from '@/core/focus/useFocusData'
import { useHabitsStore } from '@/core/habits/habits.store'
import { useHabitsData } from '@/core/habits/useHabitsData'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { lastWeeks } from '@/core/work/calendar.logic'
import { useWorkspaceData } from '@/core/work/useWorkspaceData'
import { todayIn } from '@/core/work/work.logic'
import { useWorkStore } from '@/core/work/work.store'
import { formatMoney } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { buttonVariants } from '@/shared/ui/button.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import { habitsOfWeek, tasksOfWeek } from './review.logic'

useWorkspaceData()
useHabitsData()
useFocusData()
useFinanceData()
const work = useWorkStore()
const habits = useHabitsStore()
const focus = useFocusStore()
const finance = useFinanceStore()
const spaces = useSpacesStore()
const preferences = usePreferencesStore()

const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)
const today = computed(() => todayIn(timeZone.value))
/** Quantas semanas atrás: 0 é a atual. */
const back = ref(0)
const week = computed(
  () => lastWeeks(today.value, preferences.prefs.firstDayOfWeek, back.value + 1)[0]!,
)

const tasks = computed(() => tasksOfWeek(work.tasks, week.value, timeZone.value))
const habitRows = computed(() =>
  habitsOfWeek(habits.habits, habits.checkinsOf, week.value, today.value, timeZone.value),
)
const focused = computed(() =>
  focusBetween(focus.sessions, new Date(), timeZone.value, week.value.from, week.value.to),
)
const money = computed(() => summaryBetween(finance.transactions, week.value.from, week.value.to))

const dayText = (date: string) => date.split('-').reverse().join('/')
const moneyText = (cents: number) =>
  formatMoney(cents, preferences.prefs.currency, preferences.prefs.locale)
const figureClass = 'text-3xl font-bold tracking-tight'
const figuresClass =
  'grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-x-8 gap-y-4 wrap-anywhere'
const linkClass = buttonVariants({ variant: 'outline', size: 'sm' })
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Revisão semanal"
      description="O que os seus registros dizem sobre a semana. Hábitos, foco e finanças são só seus: ninguém do espaço vê."
    />

    <div class="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" aria-label="Semana anterior" @click="back += 1">‹</Button>
      <Button
        variant="outline"
        size="sm"
        aria-label="Próxima semana"
        :disabled="back === 0"
        @click="back -= 1"
        >›</Button
      >
      <p aria-live="polite" class="text-sm font-medium tabular-nums" data-testid="revisao-semana">
        {{ dayText(week.from) }} a {{ dayText(week.to) }}{{ back === 0 ? ' (esta semana)' : '' }}
      </p>
    </div>

    <div class="grid gap-4 lg:grid-cols-2">
      <section aria-labelledby="revisao-tarefas" :class="sectionClass" class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="revisao-tarefas" :class="sectionTitleClass">
            <CheckSquare aria-hidden="true" />Tarefas
          </h2>
          <RouterLink to="/tarefas" :class="linkClass">Abrir Tarefas</RouterLink>
        </div>
        <p v-if="work.error" role="alert" class="text-sm text-destructive">{{ work.error }}</p>
        <Skeleton v-else-if="!work.ready" label="Carregando tarefas…" :count="1" />
        <template v-else>
          <p v-if="!tasks.done.length && !tasks.open.length" :class="emptyClass">
            Nenhuma tarefa concluída ou com prazo nesta semana.
          </p>
          <template v-else>
            <dl :class="figuresClass">
              <div>
                <dt class="text-xs text-muted-foreground">Concluídas</dt>
                <dd :class="figureClass">{{ tasks.done.length }}</dd>
              </div>
              <div>
                <dt class="text-xs text-muted-foreground">Com prazo e em aberto</dt>
                <dd :class="figureClass">{{ tasks.open.length }}</dd>
              </div>
            </dl>
            <details v-if="tasks.done.length" class="text-sm">
              <summary class="cursor-pointer py-2 font-medium">Ver concluídas</summary>
              <ul :class="ruledListClass">
                <li v-for="task in tasks.done" :key="task.id" class="py-2 wrap-anywhere">
                  {{ task.title }}
                </li>
              </ul>
            </details>
            <details v-if="tasks.open.length" class="text-sm">
              <summary class="cursor-pointer py-2 font-medium">Ver em aberto</summary>
              <ul :class="ruledListClass">
                <li
                  v-for="task in tasks.open"
                  :key="task.id"
                  class="flex justify-between gap-3 py-2"
                >
                  <span class="min-w-0 wrap-anywhere">{{ task.title }}</span>
                  <span class="shrink-0 tabular-nums text-muted-foreground">{{
                    dayText(task.dueDate!)
                  }}</span>
                </li>
              </ul>
            </details>
          </template>
          <p class="text-xs text-muted-foreground">
            Do espaço {{ spaces.activeSpace?.name ?? 'Pessoal' }}, de todas as pessoas. Tarefa
            repetida volta para A fazer e não entra nas concluídas.
          </p>
        </template>
      </section>

      <section aria-labelledby="revisao-habitos" :class="sectionClass" class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="revisao-habitos" :class="sectionTitleClass">
            <Repeat aria-hidden="true" />Hábitos
          </h2>
          <RouterLink to="/habitos" :class="linkClass">Abrir Hábitos</RouterLink>
        </div>
        <p v-if="habits.error" role="alert" class="text-sm text-destructive">{{ habits.error }}</p>
        <Skeleton v-else-if="!habits.loaded" label="Carregando hábitos…" :count="1" />
        <p v-else-if="!habitRows.length" :class="emptyClass">
          Nenhum dia de hábito para contar nesta semana.
        </p>
        <template v-else>
          <ul :class="ruledListClass" class="text-sm">
            <li v-for="row in habitRows" :key="row.id" class="flex justify-between gap-3 py-2">
              <span class="min-w-0 wrap-anywhere">{{ row.name }}</span>
              <span class="shrink-0 tabular-nums">
                {{ row.done }} de {{ row.scheduled }} {{ row.scheduled === 1 ? 'dia' : 'dias' }}
              </span>
            </li>
          </ul>
          <p class="text-xs text-muted-foreground">
            Só hábitos ativos. Folgas, pausas e o dia de hoje ainda pendente não entram.
          </p>
        </template>
      </section>

      <section aria-labelledby="revisao-foco" :class="sectionClass" class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="revisao-foco" :class="sectionTitleClass"><Timer aria-hidden="true" />Foco</h2>
          <RouterLink to="/foco" :class="linkClass">Abrir Foco</RouterLink>
        </div>
        <p v-if="focus.error" role="alert" class="text-sm text-destructive">{{ focus.error }}</p>
        <Skeleton v-else-if="!focus.ready" label="Carregando foco…" :count="1" />
        <p v-else-if="!focused.sessions" :class="emptyClass">
          Nenhuma sessão de foco encerrada nesta semana.
        </p>
        <dl v-else :class="figuresClass">
          <div>
            <dt class="text-xs text-muted-foreground">Tempo de foco</dt>
            <dd :class="figureClass">{{ formatMinutes(focused.seconds) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted-foreground">Sessões</dt>
            <dd :class="figureClass">{{ focused.sessions }}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="revisao-financas" :class="sectionClass" class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="revisao-financas" :class="sectionTitleClass">
            <Wallet aria-hidden="true" />Finanças
          </h2>
          <RouterLink to="/financas" :class="linkClass">Abrir Finanças</RouterLink>
        </div>
        <p v-if="finance.error" role="alert" class="text-sm text-destructive">
          {{ finance.error }}
        </p>
        <Skeleton v-else-if="!finance.loaded" label="Carregando finanças…" :count="1" />
        <p v-else-if="!money.count" :class="emptyClass">Nenhum lançamento nesta semana.</p>
        <dl v-else :class="figuresClass">
          <div>
            <dt class="text-xs text-muted-foreground">Receitas</dt>
            <dd :class="figureClass">{{ moneyText(money.incomeCents) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted-foreground">Despesas</dt>
            <dd :class="figureClass">{{ moneyText(money.expenseCents) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-muted-foreground">Saldo</dt>
            <dd :class="figureClass">{{ moneyText(money.balanceCents) }}</dd>
          </div>
        </dl>
      </section>
    </div>
  </div>
</template>
