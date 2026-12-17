<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { ThemePreference } from '@lifeos/contracts'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useWorkStore } from '@/core/work/work.store'
import { useWorkspaceData } from '@/core/work/useWorkspaceData'
import { dueStateOf, todaySummary, todayIn } from '@/core/work/work.logic'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { env } from '@/core/config/env'
import { formatLongDate, greetingFor, hourInTimeZone } from '@/shared/lib/format'
import PageHeader from '@/shared/ui/PageHeader.vue'
import { buttonVariants } from '@/shared/ui/button.variants'

const spaces = useSpacesStore()
const preferences = usePreferencesStore()
const work = useWorkStore()
useWorkspaceData()

const THEME_LABELS: Record<ThemePreference, string> = {
  light: 'Claro',
  dark: 'Escuro',
  system: 'Automático (sistema)',
}

// Relógio atualizado a cada minuto, suficiente para saudação e data.
const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => (now.value = new Date()), 60_000)
})
onUnmounted(() => clearInterval(timer))

const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)
const greeting = computed(() => greetingFor(hourInTimeZone(now.value, timeZone.value)))
const dateLabel = computed(() => formatLongDate(now.value, timeZone.value))

const today = computed(() => todayIn(timeZone.value, now.value))
const summary = computed(() =>
  todaySummary(
    work.tasks,
    work.inboxItems.filter((item) => item.state === 'active').length,
    work.projects,
    today.value,
  ),
)
const urgent = computed(() =>
  work.tasks
    .filter(
      (task) =>
        task.state === 'active' && ['overdue', 'today'].includes(dueStateOf(task, today.value)),
    )
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
    .slice(0, 5),
)

const preferenceRows = computed(() => [
  { label: 'Fuso horário', value: timeZone.value },
  { label: 'Moeda', value: preferences.prefs.currency },
  {
    label: 'Primeiro dia da semana',
    value: preferences.prefs.firstDayOfWeek === 'monday' ? 'Segunda-feira' : 'Domingo',
  },
  {
    label: 'Tema',
    value: THEME_LABELS[preferences.prefs.theme],
  },
])
</script>

<template>
  <div class="space-y-8">
    <PageHeader :title="`${greeting}!`" :description="dateLabel" />

    <p class="text-sm text-muted-foreground">
      Espaço ativo:
      <span class="font-medium text-foreground">{{ spaces.activeSpace?.name ?? 'Pessoal' }}</span>
    </p>

    <div class="grid gap-4 md:grid-cols-2">
      <section
        aria-labelledby="hoje-titulo"
        class="space-y-4 rounded-lg border border-border bg-card p-5 text-card-foreground md:col-span-2"
      >
        <h2 id="hoje-titulo" class="text-base font-semibold">Resumo de hoje</h2>

        <p v-if="work.loading" role="status" class="text-sm text-muted-foreground">
          Carregando seus dados…
        </p>
        <p v-else-if="work.error" role="alert" class="text-sm text-destructive">{{ work.error }}</p>

        <template v-else>
          <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div class="rounded-md border border-border p-3">
              <p class="text-xs text-muted-foreground">Atrasadas</p>
              <p class="text-2xl font-semibold" data-testid="widget-atrasadas">
                {{ summary.overdue }}
              </p>
              <RouterLink
                to="/tarefas"
                class="text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                Ver tarefas
              </RouterLink>
            </div>
            <div class="rounded-md border border-border p-3">
              <p class="text-xs text-muted-foreground">Para hoje</p>
              <p class="text-2xl font-semibold" data-testid="widget-hoje">
                {{ summary.dueToday }}
              </p>
              <RouterLink
                to="/tarefas"
                class="text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                Ver tarefas
              </RouterLink>
            </div>
            <div class="rounded-md border border-border p-3">
              <p class="text-xs text-muted-foreground">Caixa de entrada</p>
              <p class="text-2xl font-semibold" data-testid="widget-caixa">
                {{ summary.inboxPending }}
              </p>
              <RouterLink
                to="/caixa-de-entrada"
                class="text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                Processar
              </RouterLink>
            </div>
            <div class="rounded-md border border-border p-3">
              <p class="text-xs text-muted-foreground">Projetos em andamento</p>
              <p class="text-2xl font-semibold" data-testid="widget-projetos">
                {{ summary.projectsActive }}
              </p>
              <RouterLink
                to="/projetos"
                class="text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                Ver projetos
              </RouterLink>
            </div>
          </div>

          <div class="space-y-2">
            <h3 class="text-sm font-medium">Atrasadas e para hoje</h3>
            <ul v-if="urgent.length" class="divide-y divide-border text-sm">
              <li
                v-for="task in urgent"
                :key="task.id"
                class="flex items-center justify-between gap-3 py-2"
              >
                <span class="min-w-0 truncate">{{ task.title }}</span>
                <span
                  class="shrink-0 rounded-sm px-2 text-xs"
                  :class="
                    dueStateOf(task, today) === 'overdue'
                      ? 'bg-destructive/10 text-destructive'
                      : 'bg-accent text-accent-foreground'
                  "
                >
                  {{ dueStateOf(task, today) === 'overdue' ? 'Atrasada' : 'Hoje' }}
                </span>
              </li>
            </ul>
            <p v-else class="text-sm text-muted-foreground">Nada atrasado nem para hoje.</p>
          </div>

          <p v-if="work.invalidCount > 0" class="text-xs text-muted-foreground">
            {{ work.invalidCount }} item(ns) não puderam ser lidos e foram ignorados.
          </p>
        </template>
      </section>

      <section
        aria-labelledby="prefs-titulo"
        class="space-y-4 rounded-lg border border-border bg-card p-5 text-card-foreground"
      >
        <div class="flex items-center justify-between gap-4">
          <h2 id="prefs-titulo" class="text-base font-semibold">Preferências ativas</h2>
          <RouterLink to="/configuracoes" :class="buttonVariants({ variant: 'ghost', size: 'sm' })">
            Alterar
          </RouterLink>
        </div>
        <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <template v-for="row in preferenceRows" :key="row.label">
            <dt class="text-muted-foreground">{{ row.label }}</dt>
            <dd class="font-medium">{{ row.value }}</dd>
          </template>
        </dl>
      </section>
    </div>
  </div>
</template>
