<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { isTaskDone, type FocusLink, type FocusSession } from '@lifeos/contracts'
import { useFocusStore } from '@/core/focus/focus.store'
import { useFocusData } from '@/core/focus/useFocusData'
import {
  KIND_LABEL,
  STATUS_LABEL,
  actualSeconds,
  canAdjust,
  dueAt,
  focusByLink,
  focusSummary,
  formatClock,
  formatMinutes,
  isDue,
  recordedSeconds,
  remainingSeconds,
  plannedSeconds,
} from '@/core/focus/focus.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { env } from '@/core/config/env'
import { compareTasks, todayIn } from '@/core/work/work.logic'
import { useWorkStore } from '@/core/work/work.store'
import { useWorkspaceData } from '@/core/work/useWorkspaceData'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'

/**
 * Foco e pausas (ADR-046). O cronômetro sai dos instantes gravados, então recarregar a página ou
 * suspender o aparelho não atrasa nem adianta o fim do bloco. Quando o bloco termina com a página
 * aberta, a sessão é encerrada no horário previsto e o aviso aparece na tela e, se permitido, no
 * sistema.
 */
useFocusData()
useWorkspaceData()
const focus = useFocusStore()
const work = useWorkStore()
const preferences = usePreferencesStore()
const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)

const now = ref(new Date())
let ticker: number | undefined

watch(
  () => focus.active?.id ?? null,
  (id) => {
    window.clearInterval(ticker)
    ticker = undefined
    if (id) ticker = window.setInterval(() => (now.value = new Date()), 1000)
  },
  { immediate: true },
)
onUnmounted(() => window.clearInterval(ticker))

const feedback = ref<string | null>(null)
const subject = ref('')
/** "task:ID", "project:ID" ou vazio. */
const target = ref('')
const focusMinutes = ref('25')
const breakMinutes = ref('5')
const adjustingId = ref<string | null>(null)
const adjustMinutes = ref('')
const adjustReason = ref('')

const notifications = ref<'default' | 'granted' | 'denied' | 'unsupported'>(
  typeof window !== 'undefined' && 'Notification' in window
    ? Notification.permission
    : 'unsupported',
)

const clock = computed(() =>
  focus.active ? formatClock(remainingSeconds(focus.active, now.value)) : '',
)
const elapsedForBar = computed(() =>
  focus.active
    ? Math.min(recordedSeconds(focus.active, now.value), plannedSeconds(focus.active))
    : 0,
)
const summary = computed(() => focusSummary(focus.sessions, now.value, timeZone.value))
const byLink = computed(() => focusByLink(focus.sessions, now.value))
const maxDaySeconds = computed(() => Math.max(60, ...summary.value.days.map((day) => day.seconds)))
const today = computed(() => todayIn(timeZone.value))
const shownHistory = computed(() => focus.history.slice(0, 20))

const openTasks = computed(() =>
  work.tasks.filter((task) => task.state === 'active' && !isTaskDone(task)).sort(compareTasks),
)
const openProjects = computed(() =>
  work.projects
    .filter((project) => project.state === 'active')
    .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')),
)

/** Trocar de espaço ou concluir a tarefa em outra aba tira a opção da lista e a escolha junto. */
watch([openTasks, openProjects], () => {
  if (target.value && !linkOf(target.value)) target.value = ''
})

/** Ligação com os nomes de agora. A tarefa leva junto o projeto dela. */
function linkOf(value: string): FocusLink | null {
  const workspaceId = work.workspaceId
  const [kind, id] = value.split(':')
  if (!workspaceId || !id) return null
  const task = kind === 'task' ? openTasks.value.find((item) => item.id === id) : undefined
  const projectId = kind === 'task' ? task?.projectId : id
  const project = work.projects.find((item) => item.id === projectId)
  if (!task && !project) return null
  return {
    workspaceId,
    task: task ? { id: task.id, title: task.title } : null,
    project: project ? { id: project.id, title: project.title } : null,
  }
}

function subjectOf(session: FocusSession): string {
  return session.subject || session.link?.task?.title || session.link?.project?.title || ''
}

function title(session: FocusSession): string {
  const label = KIND_LABEL[session.kind]
  const text = subjectOf(session)
  return text ? `${label}: ${text}` : label
}

function linkText({ link }: FocusSession): string {
  return [
    link?.task ? `Tarefa: ${link.task.title}` : '',
    link?.project ? `Projeto: ${link.project.title}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

function announce(session: FocusSession): void {
  const message =
    session.kind === 'focus'
      ? `Foco concluído${subjectOf(session) ? `: ${subjectOf(session)}` : ''}. Hora de uma pausa.`
      : 'Pausa concluída. Pronto para o próximo bloco.'
  feedback.value = message
  if (notifications.value !== 'granted') return
  try {
    new Notification(title(session), { body: message })
  } catch {
    // Alguns aparelhos exigem o service worker para mostrar aviso; a mensagem na tela continua.
  }
}

function askNotifications(): void {
  if (notifications.value === 'unsupported') return
  void Notification.requestPermission().then((permission) => {
    notifications.value = permission
  })
}

/**
 * Encerra o bloco quando o fim previsto chega, mesmo com a página aberta há muito tempo. Cada
 * versão da sessão é tentada uma vez, para um erro não virar um laço.
 */
let lastAttempt = ''
watch(
  [now, () => focus.active],
  async ([instant, session]) => {
    if (!session || session.status !== 'running' || !isDue(session, instant)) return
    const attempt = `${session.id}:${session.version}`
    if (attempt === lastAttempt) return
    lastAttempt = attempt
    const end = dueAt(session) ?? instant
    if (await focus.complete(session, end)) announce(session)
  },
  { immediate: true },
)

async function startFocus(): Promise<void> {
  feedback.value = null
  focus.clearActionError()
  const savedSubject = subject.value.trim()
  const link = linkOf(target.value)
  const ok = await focus.startSession({
    kind: 'focus',
    plannedMinutes: Number(focusMinutes.value),
    subject: savedSubject,
    link,
  })
  if (ok) {
    feedback.value = `Foco iniciado: ${focusMinutes.value} minutos.`
    // Limpa só se o campo ainda tiver o assunto salvo, para não apagar o que foi digitado durante o save.
    if (subject.value.trim() === savedSubject) subject.value = ''
  }
}

async function startBreak(): Promise<void> {
  feedback.value = null
  focus.clearActionError()
  const ok = await focus.startSession({
    kind: 'break',
    plannedMinutes: Number(breakMinutes.value),
    subject: '',
  })
  if (ok) feedback.value = `Pausa iniciada: ${breakMinutes.value} minutos.`
}

async function run(action: () => Promise<boolean>, message: string): Promise<void> {
  feedback.value = null
  focus.clearActionError()
  if (await action()) feedback.value = message
}

/** Ações sobre a sessão em andamento. Sem sessão, não fazem nada. */
function pauseCurrent(): Promise<void> {
  const session = focus.active
  if (!session) return Promise.resolve()
  return run(() => focus.pause(session), 'Bloco pausado. O tempo parou.')
}

function resumeCurrent(): Promise<void> {
  const session = focus.active
  if (!session) return Promise.resolve()
  return run(() => focus.resume(session), 'Bloco retomado.')
}

function cancelCurrent(): Promise<void> {
  const session = focus.active
  if (!session) return Promise.resolve()
  return run(() => focus.cancel(session), 'Bloco cancelado. O tempo registrado ficou no histórico.')
}

function openAdjust(session: FocusSession): void {
  adjustingId.value = session.id
  adjustMinutes.value = ''
  adjustReason.value = ''
  feedback.value = null
  focus.clearActionError()
}

async function saveAdjust(session: FocusSession): Promise<void> {
  feedback.value = null
  focus.clearActionError()
  const minutes = Number(String(adjustMinutes.value).trim())
  if (String(adjustMinutes.value).trim() === '' || Number.isNaN(minutes)) {
    focus.reportActionError('Informe quantos minutos ajustar (use sinal de menos para tirar).')
    return
  }
  const ok = await focus.adjust(session, { minutes, reason: adjustReason.value })
  if (ok) {
    adjustingId.value = null
    feedback.value = 'Ajuste registrado no histórico.'
  }
}

function adjustmentsText(session: FocusSession): string {
  const count = session.adjustments.length
  return count === 0 ? '' : ` · ${count} ${count === 1 ? 'ajuste' : 'ajustes'}`
}

function timeText(session: FocusSession): string {
  return formatMinutes(actualSeconds(session, now.value))
}

function dayName(date: string): string {
  return `${date.slice(8)}/${date.slice(5, 7)}`
}

function barWidth(seconds: number): string {
  return `${Math.round((seconds / maxDaySeconds.value) * 100)}%`
}

function disabled(): boolean {
  return focus.isBusy || !focus.ready
}
</script>

<template>
  <div class="space-y-10">
    <PageHeader
      title="Foco"
      description="Blocos de foco e pausas. O cronômetro continua certo mesmo se você recarregar a página ou suspender o aparelho."
    />

    <p v-if="focus.error" role="alert" class="text-sm text-destructive">{{ focus.error }}</p>
    <p v-if="focus.actionError" role="alert" class="text-sm text-destructive">
      {{ focus.actionError }}
    </p>
    <p v-if="feedback" role="status" class="text-sm text-muted-foreground">{{ feedback }}</p>

    <section
      v-if="notifications === 'default'"
      aria-labelledby="foco-aviso"
      class="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted p-4"
    >
      <h2 id="foco-aviso" class="text-sm font-medium">Quer um aviso ao terminar o bloco?</h2>
      <Button variant="outline" size="sm" @click="askNotifications">Permitir avisos</Button>
    </section>

    <section aria-labelledby="foco-agora" :class="sectionClass" class="space-y-4">
      <h2 id="foco-agora" :class="sectionTitleClass">Agora</h2>

      <div v-if="focus.active" class="space-y-4">
        <div class="space-y-1">
          <p class="text-sm text-muted-foreground">
            {{ title(focus.active) }} · {{ STATUS_LABEL[focus.active.status] }}
          </p>
          <p v-if="linkText(focus.active)" class="text-sm wrap-anywhere text-muted-foreground">
            {{ linkText(focus.active) }}
          </p>
          <p
            class="font-display text-5xl font-bold tracking-tight tabular-nums"
            aria-label="Tempo restante"
          >
            {{ clock }}
          </p>
          <p class="text-sm text-muted-foreground">
            restante de {{ focus.active.plannedMinutes }} min
          </p>
        </div>
        <progress
          class="h-2 w-full appearance-none overflow-hidden rounded-full border-0 bg-muted [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
          :value="elapsedForBar"
          :max="plannedSeconds(focus.active)"
          aria-label="Progresso do bloco"
        />
        <div class="flex flex-wrap gap-2">
          <Button
            v-if="focus.active.status === 'running'"
            variant="outline"
            :disabled="disabled()"
            @click="pauseCurrent"
          >
            Pausar
          </Button>
          <Button v-else :disabled="disabled()" @click="resumeCurrent"> Retomar </Button>
          <Button variant="ghost" :disabled="disabled()" @click="cancelCurrent">
            Cancelar bloco
          </Button>
        </div>
      </div>

      <div v-else class="grid gap-6 md:grid-cols-2">
        <form class="grid gap-3" novalidate @submit.prevent="startFocus">
          <h3 class="text-sm font-semibold">Foco</h3>
          <div class="space-y-1">
            <label for="foco-assunto" class="text-sm font-medium">O que você vai fazer?</label>
            <input
              id="foco-assunto"
              v-model="subject"
              type="text"
              maxlength="120"
              :class="fieldClass"
              placeholder="Ex.: relatório, estudo de inglês"
            />
          </div>
          <div class="space-y-1">
            <label for="foco-ligacao" class="text-sm font-medium"
              >Tarefa ou projeto (opcional)</label
            >
            <select id="foco-ligacao" v-model="target" :class="fieldClass">
              <option value="">Nenhum</option>
              <optgroup v-if="openTasks.length" label="Tarefas abertas">
                <option v-for="task in openTasks" :key="task.id" :value="`task:${task.id}`">
                  {{ task.title }}
                </option>
              </optgroup>
              <optgroup v-if="openProjects.length" label="Projetos">
                <option
                  v-for="project in openProjects"
                  :key="project.id"
                  :value="`project:${project.id}`"
                >
                  {{ project.title }}
                </option>
              </optgroup>
            </select>
          </div>
          <div class="space-y-1">
            <label for="foco-minutos" class="text-sm font-medium">Minutos</label>
            <input
              id="foco-minutos"
              v-model="focusMinutes"
              type="number"
              min="1"
              max="240"
              step="1"
              :class="fieldClass"
            />
          </div>
          <div>
            <Button type="submit" :busy="focus.isBusy" :disabled="!focus.ready"
              >Iniciar foco</Button
            >
          </div>
        </form>

        <form class="grid content-start gap-3" novalidate @submit.prevent="startBreak">
          <h3 class="text-sm font-semibold">Pausa</h3>
          <div class="space-y-1">
            <label for="pausa-minutos" class="text-sm font-medium">Minutos de pausa</label>
            <input
              id="pausa-minutos"
              v-model="breakMinutes"
              type="number"
              min="1"
              max="240"
              step="1"
              :class="fieldClass"
            />
          </div>
          <p class="text-xs text-muted-foreground">A pausa não entra no tempo de foco do resumo.</p>
          <div>
            <Button type="submit" variant="outline" :busy="focus.isBusy" :disabled="!focus.ready"
              >Iniciar pausa</Button
            >
          </div>
        </form>
      </div>
    </section>

    <section aria-labelledby="foco-resumo" :class="sectionClass" class="space-y-3">
      <h2 id="foco-resumo" :class="sectionTitleClass">Resumo</h2>
      <p class="text-sm">
        Hoje: <strong>{{ formatMinutes(summary.todaySeconds) }}</strong> ({{
          summary.todaySessions
        }}
        {{ summary.todaySessions === 1 ? 'sessão' : 'sessões' }})
      </p>
      <ol class="space-y-2" aria-label="Últimos 7 dias">
        <li
          v-for="day in summary.days"
          :key="day.date"
          class="grid grid-cols-[4rem_1fr_5rem] items-center gap-3 text-sm"
        >
          <span
            class="text-muted-foreground"
            :class="day.date === today ? 'font-semibold text-foreground' : ''"
          >
            {{ dayName(day.date) }}
          </span>
          <span class="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <span class="block h-full bg-primary" :style="{ width: barWidth(day.seconds) }" />
          </span>
          <span class="text-right tabular-nums">{{ formatMinutes(day.seconds) }}</span>
        </li>
      </ol>
    </section>

    <section
      v-if="byLink.groups.length"
      aria-labelledby="foco-ligacoes"
      :class="sectionClass"
      class="space-y-3"
    >
      <h2 id="foco-ligacoes" :class="sectionTitleClass">Por projeto e tarefa</h2>
      <p class="text-sm text-muted-foreground">
        Desde o início: {{ formatMinutes(byLink.totalSeconds) }} de foco, dos quais
        {{ formatMinutes(byLink.unlinkedSeconds) }} sem ligação. O tempo de um projeto já inclui o
        das tarefas dele.
      </p>
      <ul :class="ruledListClass" class="text-sm">
        <li
          v-for="group in byLink.groups"
          :key="`${group.kind}:${group.id}`"
          class="space-y-2 py-3"
        >
          <p class="flex justify-between gap-3 font-medium">
            <span class="min-w-0 wrap-anywhere"
              >{{ group.kind === 'project' ? 'Projeto' : 'Tarefa' }}: {{ group.title }}</span
            >
            <span class="shrink-0 tabular-nums">{{ formatMinutes(group.seconds) }}</span>
          </p>
          <ul v-if="group.tasks.length" class="space-y-1 pl-4 text-muted-foreground">
            <li v-for="task in group.tasks" :key="task.id" class="flex justify-between gap-3">
              <span class="min-w-0 wrap-anywhere">{{ task.title }}</span>
              <span class="shrink-0 tabular-nums">{{ formatMinutes(task.seconds) }}</span>
            </li>
          </ul>
        </li>
      </ul>
    </section>

    <section aria-labelledby="foco-historico" :class="sectionClass" class="space-y-3">
      <h2 id="foco-historico" :class="sectionTitleClass">Histórico</h2>
      <p v-if="shownHistory.length === 0" :class="emptyClass">Nenhuma sessão encerrada ainda.</p>
      <ul v-else :class="ruledListClass">
        <li v-for="session in shownHistory" :key="session.id" class="space-y-3 px-3 py-4">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <p class="min-w-0 truncate text-sm font-medium">{{ title(session) }}</p>
            <p class="text-sm tabular-nums">{{ timeText(session) }}</p>
          </div>
          <p class="text-xs text-muted-foreground">
            {{ STATUS_LABEL[session.status] }} · planejado {{ session.plannedMinutes }} min{{
              adjustmentsText(session)
            }}
          </p>
          <p v-if="linkText(session)" class="text-xs wrap-anywhere text-muted-foreground">
            {{ linkText(session) }}
          </p>

          <div v-if="canAdjust(session)">
            <Button
              v-if="adjustingId !== session.id"
              variant="outline"
              size="sm"
              :aria-label="`Ajustar tempo de ${title(session)}`"
              :disabled="disabled()"
              @click="openAdjust(session)"
            >
              Ajustar tempo
            </Button>
            <form
              v-else
              class="grid gap-3 sm:grid-cols-[8rem_1fr_auto]"
              novalidate
              @submit.prevent="saveAdjust(session)"
            >
              <div class="space-y-1">
                <label :for="`ajuste-min-${session.id}`" class="text-sm font-medium">Minutos</label>
                <input
                  :id="`ajuste-min-${session.id}`"
                  v-model="adjustMinutes"
                  type="number"
                  step="1"
                  :class="fieldClass"
                />
              </div>
              <div class="space-y-1">
                <label :for="`ajuste-motivo-${session.id}`" class="text-sm font-medium"
                  >Motivo</label
                >
                <input
                  :id="`ajuste-motivo-${session.id}`"
                  v-model="adjustReason"
                  type="text"
                  maxlength="120"
                  :class="fieldClass"
                  placeholder="Ex.: esqueci de iniciar"
                />
              </div>
              <div class="flex items-end gap-2">
                <Button type="submit" size="sm" :busy="focus.isBusy" :disabled="!focus.ready"
                  >Salvar ajuste</Button
                >
                <Button variant="ghost" size="sm" type="button" @click="adjustingId = null">
                  Cancelar
                </Button>
              </div>
            </form>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
