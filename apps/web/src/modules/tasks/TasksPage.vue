<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  DESCRIPTION_MAX,
  PRIORITIES,
  TASK_STATUSES,
  TITLE_MAX,
  type Priority,
  type Recurrence,
  type Task,
  type TaskStatus,
  type TaskVersion,
} from '@lifeos/contracts'
import { GripVertical } from 'lucide-vue-next'
import { useWorkStore } from '@/core/work/work.store'
import { useWorkspaceData } from '@/core/work/useWorkspaceData'
import {
  PRIORITY_LABEL,
  STATUS_LABEL,
  TASK_VIEWS,
  TASK_VIEW_LABEL,
  blockersOf,
  describeRecurrence,
  dueStateOf,
  filterTasks,
  groupByStatus,
  nextDueDate,
  tasksForView,
  todayIn,
  type TaskView,
} from '@/core/work/work.logic'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { columnTitle, overWipLimit, visibleColumns } from '@/core/work/board-columns'
import { useBoardDrag } from './board-drag'
import {
  filtersOfSpace,
  removeFilter,
  saveFilter,
  type TaskScreenState,
} from '@/core/work/saved-filters'
import BoardColumnsPanel from './BoardColumnsPanel.vue'
import TaskDescription from './TaskDescription.vue'
import {
  CARD_FIELD_KEYS,
  CARD_PREFS_KEY,
  parseCardPrefs,
  type CardFieldKey,
} from './kanban-card-prefs'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'

useWorkspaceData()
const work = useWorkStore()
const spaces = useSpacesStore()
const preferences = usePreferencesStore()

/** Visão ativa: uma das visões de tarefas (Kanban, lista, prazos, backlog) ou a lixeira. */
const view = ref<TaskView | 'trash'>('board')

/**
 * Cartão sendo arrastado (ADR-079): ao segurar, encolhe um pouco; ao começar a arrastar, levanta.
 * Movimento reduzido: só a sombra e a opacidade mudam.
 */
function dragStateOf(task: Task): 'segurando' | 'levantado' | undefined {
  if (drag.value?.taskId !== task.id) return undefined
  return drag.value.moving ? 'levantado' : 'segurando'
}

function liftClass(task: Task): string {
  const state = dragStateOf(task)
  if (state === 'levantado')
    return 'relative z-10 scale-[1.03] rotate-1 shadow-lg opacity-90 motion-reduce:scale-100 motion-reduce:rotate-0'
  if (state === 'segurando') return 'scale-[0.98] motion-reduce:scale-100'
  return ''
}

/** Aparência dos cartões, guardada neste aparelho (ADR-078). */
const CARD_FIELD_OPTIONS: { key: CardFieldKey; label: string }[] = [
  { key: 'priority', label: 'Prioridade' },
  { key: 'project', label: 'Projeto' },
  { key: 'due', label: 'Prazo' },
  { key: 'recurrence', label: 'Recorrência' },
]
function readCardPrefs(): string | null {
  try {
    return window.localStorage.getItem(CARD_PREFS_KEY)
  } catch {
    return null
  }
}
const cardPrefs = ref(parseCardPrefs(readCardPrefs()))
watch(
  cardPrefs,
  (value) => {
    try {
      window.localStorage.setItem(CARD_PREFS_KEY, JSON.stringify(value))
    } catch {
      // Armazenamento cheio ou bloqueado: a escolha vale só nesta tela.
    }
  },
  { deep: true },
)
const query = ref('')
const priorityFilter = ref<Priority | 'all'>('all')
const projectFilter = ref<string | 'all'>('all')
const filterName = ref('')
const filterError = ref<string | null>(null)

const draftTitle = ref('')
const draftDescription = ref('')
const draftStatus = ref<TaskStatus>('todo')
const draftPriority = ref<Priority>('none')
const draftProject = ref<string>('')
const draftDue = ref<string>('')
const draftEstimate = ref<string>('')
const draftRepeat = ref<'' | Recurrence['unit']>('')
/** Versões anteriores por tarefa. null = falha ao carregar. */
const history = ref<Record<string, TaskVersion[] | null>>({})
const historyLoading = ref<Record<string, boolean>>({})
const formError = ref<string | null>(null)
const feedback = ref<string | null>(null)
const showColumns = ref(false)
const listError = ref<string | null>(null)

const today = computed(() => todayIn(preferences.prefs.timeZone || 'Europe/Lisbon'))
const projectNames = computed(
  () => new Map(work.projects.map((project) => [project.id, project.title])),
)
const activeProjects = computed(() => work.projects.filter((project) => project.state === 'active'))

const visible = computed(() =>
  filterTasks(
    work.tasks.filter((task) => task.state === 'active'),
    { query: query.value, priority: priorityFilter.value, projectId: projectFilter.value },
  ),
)
const columns = computed(() => groupByStatus(visible.value))

// Colunas do quadro: a configuração fica na conta (ADR-060); o estado de cada tarefa não muda.
const boardColumns = computed(() => visibleColumns(preferences.prefs.boardColumns))
const hiddenTasks = computed(() =>
  preferences.prefs.boardColumns
    .filter((column) => column.hidden)
    .reduce((total, column) => total + columns.value[column.status].length, 0),
)
// Papel do espaço: leitor vê o quadro, mas não move cartões (as regras do Firestore recusam a escrita).
const canEdit = computed(() => spaces.activeSpace?.role !== 'viewer')
const board = useBoardDrag({
  columns: () => preferences.prefs.boardColumns,
  enabled: () => canEdit.value && work.ready && !work.isBusy,
  onDrop: (taskId, status) => void dropOn(taskId, status),
})
const drag = board.state
const lastMove = ref<{ taskId: string; from: TaskStatus; to: TaskStatus } | null>(null)

function isOver(status: TaskStatus): boolean {
  return drag.value !== null && drag.value.over === status && drag.value.over !== drag.value.from
}

function titleOf(status: TaskStatus): string {
  const column = preferences.prefs.boardColumns.find((item) => item.status === status)
  return column ? columnTitle(column) : STATUS_LABEL[status]
}

const dragAnnouncement = computed(() =>
  drag.value?.mode === 'keyboard'
    ? `Destino: ${titleOf(drag.value.over)}. Espaço solta, Esc cancela.`
    : '',
)

function onHandleDown(event: PointerEvent, task: Task): void {
  if (!canEdit.value || !work.ready || work.isBusy) return
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  board.begin(task.id, task.status, 'pointer', { x: event.clientX, y: event.clientY })
}

function onHandleKey(event: KeyboardEvent, task: Task): void {
  const active = drag.value?.taskId === task.id && drag.value.mode === 'keyboard'
  if (!active) {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      board.begin(task.id, task.status, 'keyboard')
    }
    return
  }
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    board.step(event.key === 'ArrowLeft' ? -1 : 1)
  } else if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault()
    board.finish('keyboard')
  } else if (event.key === 'Escape') {
    event.preventDefault()
    board.cancel()
  }
}

/** Solta o cartão em outra coluna. Sem atualização antecipada: se a gravação falhar, ele não muda. */
async function dropOn(taskId: string, status: TaskStatus): Promise<void> {
  const task = work.tasks.find((item) => item.id === taskId)
  if (!task || task.status === status) return
  const from = task.status
  await move(task, status)
  const recurring = Boolean(task.recurrence) && (from === 'done' || status === 'done')
  lastMove.value = listError.value === null && !recurring ? { taskId, from, to: status } : null
}

/** Desfaz o último arraste. Tarefa repetida fica de fora: concluir gera a próxima ocorrência. */
async function undoMove(): Promise<void> {
  const last = lastMove.value
  if (!last) return
  lastMove.value = null
  const task = work.tasks.find((item) => item.id === last.taskId)
  if (task) await move(task, last.from)
}

const COLOR_BAR = {
  neutral: 'bg-muted-foreground',
  info: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-destructive',
  primary: 'bg-primary',
} as const

/** Filtros salvos do espaço ativo. Ficam nas preferências da conta (ADR-038). */
const savedFilters = computed(() =>
  filtersOfSpace(preferences.prefs.savedTaskFilters, spaces.activeSpace?.id ?? null),
)

function currentScreenState(): TaskScreenState {
  return {
    view: view.value === 'trash' ? 'board' : view.value,
    query: query.value,
    priority: priorityFilter.value,
    projectId: projectFilter.value === 'all' ? null : projectFilter.value,
  }
}

function saveCurrentFilter(): void {
  feedback.value = null
  filterError.value = null
  const workspaceId = spaces.activeSpace?.id
  if (!workspaceId) {
    filterError.value = 'Espere o espaço carregar para salvar o filtro.'
    return
  }
  const result = saveFilter(preferences.prefs.savedTaskFilters, {
    id: crypto.randomUUID(),
    name: filterName.value,
    workspaceId,
    state: currentScreenState(),
  })
  if (!result.ok) {
    filterError.value = result.error
    return
  }
  preferences.update({ savedTaskFilters: result.filters })
  filterName.value = ''
  feedback.value = 'Filtro salvo.'
}

function applyFilter(item: (typeof savedFilters.value)[number]): void {
  feedback.value = null
  view.value = item.view
  query.value = item.query
  priorityFilter.value = item.priority
  // Projeto que já não existe não vira filtro vazio: mostra todos.
  projectFilter.value =
    item.projectId && activeProjects.value.some((project) => project.id === item.projectId)
      ? item.projectId
      : 'all'
  feedback.value = `Filtro "${item.name}" aplicado.`
}

function deleteFilter(item: (typeof savedFilters.value)[number]): void {
  feedback.value = null
  preferences.update({
    savedTaskFilters: removeFilter(preferences.prefs.savedTaskFilters, item.id),
  })
  feedback.value = 'Filtro removido.'
}
/** Tarefas da visão de lista ativa, já com os filtros de busca, prioridade e projeto. */
const listTasks = computed(() => {
  const current = view.value
  if (current === 'board' || current === 'trash') return []
  return tasksForView(current, visible.value, today.value)
})
const trashed = computed(() => work.tasks.filter((task) => task.state === 'deleted'))

function resetDraft(): void {
  draftTitle.value = ''
  draftDescription.value = ''
  draftStatus.value = 'todo'
  draftPriority.value = 'none'
  draftProject.value = ''
  draftDue.value = ''
  draftEstimate.value = ''
  draftRepeat.value = ''
}

async function addTask(): Promise<void> {
  feedback.value = null
  formError.value = null
  // O v-model de <input type="number"> entrega número, não texto: normaliza antes de usar.
  const estimate = String(draftEstimate.value ?? '').trim()
  const ok = await work.createTask({
    title: draftTitle.value,
    status: draftStatus.value,
    priority: draftPriority.value,
    projectId: draftProject.value || null,
    dueDate: draftDue.value || null,
    estimateMinutes: estimate ? Number(estimate) : null,
    description: draftDescription.value,
    recurrence: draftRepeat.value ? { unit: draftRepeat.value, interval: 1 } : null,
  })
  if (ok) {
    resetDraft()
    feedback.value = 'Tarefa criada.'
  } else {
    formError.value = work.actionError
  }
}

async function run(action: () => Promise<boolean>, success: string): Promise<void> {
  feedback.value = null
  listError.value = null
  if (await action()) feedback.value = success
  else listError.value = work.actionError
}

/** Data civil AAAA-MM-DD em DD/MM/AAAA, para mensagens. */
function brDate(value: string): string {
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}

/** Mensagem ao concluir: tarefa repetida volta a "A fazer" com o próximo prazo. */
function completionMessage(task: Task): string {
  if (task.recurrence && task.dueDate) {
    return `Concluída. Próxima ocorrência em ${brDate(nextDueDate(task.dueDate, task.recurrence))}.`
  }
  return 'Tarefa concluída.'
}

function move(task: Task, status: TaskStatus): Promise<void> {
  if (status === 'done' && task.status !== 'done' && openBlockers(task).length > 0) {
    listError.value = `Conclua antes: ${openBlockers(task)
      .map((item) => item.title)
      .join(', ')}.`
    return Promise.resolve()
  }
  const success =
    status === 'done' && task.status !== 'done' && task.recurrence
      ? completionMessage(task)
      : `Movida para "${STATUS_LABEL[status]}".`
  return run(() => work.moveTask(task, status), success)
}

function toggle(task: Task): Promise<void> {
  return run(
    () => work.toggleDone(task),
    task.status === 'done' ? 'Tarefa reaberta.' : completionMessage(task),
  )
}

/** Carrega o histórico ao abrir o bloco (sempre de novo, para refletir alterações recentes). */
async function loadHistory(task: Task): Promise<void> {
  historyLoading.value[task.id] = true
  history.value[task.id] = await work.loadTaskHistory(task)
  historyLoading.value[task.id] = false
}

function onHistoryToggle(task: Task, event: Event): void {
  if ((event.target as HTMLDetailsElement).open) void loadHistory(task)
}

function whenLabel(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: preferences.prefs.timeZone || 'Europe/Lisbon',
  }).format(new Date(iso))
}

async function restoreVersion(task: Task, version: TaskVersion): Promise<void> {
  await run(() => work.restoreTaskVersion(task, version), `Versão ${version.version} restaurada.`)
  await loadHistory(task)
}

function setRepeat(task: Task, value: '' | Recurrence['unit']): Promise<void> {
  const recurrence = value ? { unit: value, interval: 1 } : null
  return run(() => work.setRecurrence(task, recurrence), 'Repetição atualizada.')
}

/** Rótulo do botão de lixeira: inclui o título entre aspas, para leitores de tela e testes. */
function trashLabel(task: Task): string {
  return `Enviar "${task.title}" para a lixeira`
}

function trash(task: Task): Promise<void> {
  return run(() => work.trashTask(task), 'Tarefa enviada para a lixeira.')
}

function restore(task: Task): Promise<void> {
  return run(() => work.restoreTask(task), 'Tarefa restaurada.')
}

/** Tarefas que ainda bloqueiam esta (dependências ativas e não concluídas). */
function openBlockers(task: Task): Task[] {
  return blockersOf(task, work.tasks)
}

/** Outras tarefas ativas que podem ser marcadas como dependência. */
function dependencyOptions(task: Task): Task[] {
  return work.tasks.filter((item) => item.state === 'active' && item.id !== task.id)
}

function toggleDependency(task: Task, otherId: string, checked: boolean): Promise<void> {
  const next = checked
    ? [...task.blockedBy, otherId]
    : task.blockedBy.filter((id) => id !== otherId)
  return run(() => work.setDependencies(task, next), 'Dependências salvas.')
}

/** Edição na tabela: cada campo grava sozinho ao sair do controle (evento change). */
function renameTask(task: Task, value: string): Promise<void> {
  const title = value.trim()
  if (title === task.title) return Promise.resolve()
  return run(() => work.updateTask(task, { title }), 'Título atualizado.')
}

function saveDescription(task: Task, description: string): Promise<void> {
  return run(() => work.updateTask(task, { description }), 'Descrição salva.')
}

function setPriority(task: Task, value: Priority): Promise<void> {
  return run(() => work.updateTask(task, { priority: value }), 'Prioridade atualizada.')
}

function setDue(task: Task, value: string): Promise<void> {
  return run(() => work.updateTask(task, { dueDate: value || null }), 'Prazo atualizado.')
}

function dueLabel(task: Task): { text: string; tone: string } | null {
  const state = dueStateOf(task, today.value)
  if (state === 'overdue') return { text: `Atrasada: ${task.dueDate}`, tone: 'text-destructive' }
  if (state === 'today') return { text: 'Vence hoje', tone: 'text-foreground' }
  if (state === 'upcoming' && task.dueDate)
    return { text: `Prazo ${task.dueDate}`, tone: 'text-muted-foreground' }
  return null
}

const STATUS_OPTIONS = TASK_STATUSES
const PRIORITY_OPTIONS = PRIORITIES
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Tarefas"
      description="Kanban, lista e visões por prazo, com lixeira. Tudo fica salvo no seu espaço."
    />

    <div class="flex flex-wrap items-center gap-2" role="tablist" aria-label="Visões de tarefas">
      <Button
        v-for="option in TASK_VIEWS"
        :key="option"
        role="tab"
        :aria-selected="view === option"
        :variant="view === option ? 'default' : 'outline'"
        size="sm"
        @click="view = option"
      >
        {{ TASK_VIEW_LABEL[option] }}
      </Button>
      <Button
        role="tab"
        :aria-selected="view === 'trash'"
        :variant="view === 'trash' ? 'default' : 'outline'"
        size="sm"
        @click="view = 'trash'"
      >
        Lixeira ({{ trashed.length }})
      </Button>
      <span class="text-xs text-muted-foreground">Espaço: {{ spaces.activeSpace?.name }}</span>
    </div>

    <p v-if="work.error" role="alert" class="text-sm text-destructive">{{ work.error }}</p>
    <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>
    <Button v-if="lastMove && view === 'board'" variant="outline" size="sm" @click="undoMove">
      Desfazer movimento
    </Button>
    <p v-if="listError" role="alert" class="text-sm text-destructive">{{ listError }}</p>

    <template v-if="view !== 'trash'">
      <section aria-labelledby="filtros" class="grid gap-3 sm:grid-cols-3">
        <h2 id="filtros" class="sr-only">Filtros</h2>
        <div class="space-y-1">
          <label for="busca-tarefas" class="text-sm font-medium">Buscar</label>
          <input
            id="busca-tarefas"
            v-model="query"
            type="search"
            placeholder="Título ou descrição"
            :class="fieldClass"
          />
        </div>
        <div class="space-y-1">
          <label for="filtro-prioridade" class="text-sm font-medium">Prioridade</label>
          <select id="filtro-prioridade" v-model="priorityFilter" :class="fieldClass">
            <option value="all">Todas</option>
            <option v-for="priority in PRIORITY_OPTIONS" :key="priority" :value="priority">
              {{ PRIORITY_LABEL[priority] }}
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label for="filtro-projeto" class="text-sm font-medium">Projeto</label>
          <select id="filtro-projeto" v-model="projectFilter" :class="fieldClass">
            <option value="all">Todos</option>
            <option v-for="project in activeProjects" :key="project.id" :value="project.id">
              {{ project.title }}
            </option>
          </select>
        </div>
      </section>

      <div v-if="view === 'board'" class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="outline"
            size="sm"
            aria-controls="colunas-quadro"
            :aria-expanded="showColumns"
            @click="showColumns = !showColumns"
          >
            Colunas do quadro
          </Button>
          <p v-if="hiddenTasks > 0" class="text-xs text-muted-foreground">
            {{ hiddenTasks }} tarefa(s) em colunas ocultas, fora do quadro.
          </p>
        </div>
        <BoardColumnsPanel v-if="showColumns" id="colunas-quadro" />
        <p v-if="!canEdit" class="text-sm text-muted-foreground">
          Você pode ver este espaço, mas não mover tarefas.
        </p>
        <p id="arrastar-ajuda" class="text-xs text-muted-foreground">
          Pelo teclado: foque o ícone de arrastar, aperte Espaço, troque de coluna com as setas e
          aperte Espaço para soltar. Esc cancela.
        </p>
        <p class="sr-only" aria-live="polite">{{ dragAnnouncement }}</p>
      </div>

      <div v-if="view === 'board'" class="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <div class="flex items-center gap-2">
          <label for="densidade-cartoes">Densidade dos cartões</label>
          <select
            id="densidade-cartoes"
            v-model="cardPrefs.density"
            :class="fieldClass"
            class="h-8 w-auto text-xs"
          >
            <option value="comfortable">Confortável</option>
            <option value="compact">Compacta</option>
          </select>
        </div>
        <fieldset class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <legend class="mr-1">Campos no cartão:</legend>
          <label
            v-for="field in CARD_FIELD_OPTIONS"
            :key="field.key"
            class="flex items-center gap-1"
          >
            <input v-model="cardPrefs.fields[field.key]" type="checkbox" class="size-4" />
            {{ field.label }}
          </label>
        </fieldset>
      </div>

      <Skeleton
        v-if="!work.ready"
        label="Carregando tarefas…"
        :count="view === 'board' ? 5 : 3"
        :class="view === 'board' ? 'md:grid-cols-5' : ''"
        :block-class="view === 'board' ? 'h-48' : 'h-16'"
      />

      <div
        v-else-if="view === 'board'"
        role="region"
        aria-label="Colunas do Kanban"
        tabindex="0"
        class="grid gap-3 overflow-x-auto md:grid-cols-5"
      >
        <section
          v-for="column in boardColumns"
          :key="column.status"
          :aria-labelledby="`coluna-${column.status}`"
          :data-status="column.status"
          class="flex min-w-44 flex-col gap-2 rounded-lg border border-border bg-muted/40 p-3 transition-colors duration-150 motion-reduce:transition-none"
          :class="isOver(column.status) ? 'ring-2 ring-ring' : ''"
        >
          <h2
            :id="`coluna-${column.status}`"
            class="flex min-w-0 items-center justify-between text-sm font-semibold"
          >
            {{ columnTitle(column) }}
            <span class="text-xs font-normal text-muted-foreground"
              >{{ columns[column.status].length
              }}{{ column.wipLimit ? ` / ${column.wipLimit}` : '' }}</span
            >
          </h2>
          <span aria-hidden="true" class="h-1 rounded-full" :class="COLOR_BAR[column.color]" />
          <p
            v-if="overWipLimit(columns[column.status].length, column.wipLimit)"
            class="text-xs text-warning"
          >
            Acima do limite de {{ column.wipLimit }} em andamento
          </p>
          <p v-if="isOver(column.status)" class="text-xs font-medium text-foreground">
            Soltar aqui
          </p>
          <p
            v-if="columns[column.status].length === 0"
            class="py-4 text-center text-xs text-muted-foreground"
          >
            Vazia
          </p>
          <article
            v-for="task in columns[column.status]"
            :key="task.id"
            class="rounded-md border border-border bg-card text-sm transition-[opacity,transform] duration-150 motion-reduce:transition-none"
            :class="[
              cardPrefs.density === 'compact' ? 'space-y-1 p-2' : 'space-y-2 p-3',
              liftClass(task),
            ]"
            :data-arrasto="dragStateOf(task)"
          >
            <div class="flex items-start gap-2">
              <button
                type="button"
                class="touch-none grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                :disabled="!canEdit || !work.ready || work.isBusy"
                :aria-label="`Arrastar: ${task.title}`"
                aria-describedby="arrastar-ajuda"
                @pointerdown="onHandleDown($event, task)"
                @pointermove="board.pointerMove($event)"
                @pointerup="board.finish('pointer')"
                @pointercancel="board.cancel()"
                @keydown="onHandleKey($event, task)"
              >
                <GripVertical class="size-4" aria-hidden="true" />
              </button>
              <h3
                class="min-w-0 flex-1 break-words font-medium"
                :class="task.status === 'done' ? 'line-through opacity-70' : ''"
              >
                {{ task.title }}
              </h3>
            </div>
            <p
              v-if="CARD_FIELD_KEYS.some((key) => cardPrefs.fields[key])"
              class="flex flex-wrap gap-x-2 text-xs text-muted-foreground"
            >
              <span v-if="cardPrefs.fields.priority">{{ PRIORITY_LABEL[task.priority] }}</span>
              <span
                v-if="
                  cardPrefs.fields.project && task.projectId && projectNames.get(task.projectId)
                "
                >{{ projectNames.get(task.projectId) }}</span
              >
              <span v-if="cardPrefs.fields.due && dueLabel(task)" :class="dueLabel(task)?.tone">{{
                dueLabel(task)?.text
              }}</span>
              <span v-if="cardPrefs.fields.recurrence && task.recurrence">{{
                describeRecurrence(task.recurrence)
              }}</span>
            </p>
            <TaskDescription
              :task="task"
              :can-edit="canEdit"
              :busy="work.isBusy || !work.ready"
              @save="saveDescription(task, $event)"
            />
            <div class="flex flex-wrap items-center gap-2">
              <label class="sr-only" :for="`mover-${task.id}`">Mover "{{ task.title }}"</label>
              <select
                :id="`mover-${task.id}`"
                :value="task.status"
                :class="fieldClass"
                class="h-8 w-auto text-xs"
                :disabled="work.isBusy || !work.ready || !canEdit"
                @change="move(task, ($event.target as HTMLSelectElement).value as TaskStatus)"
              >
                <option v-for="option in STATUS_OPTIONS" :key="option" :value="option">
                  {{ STATUS_LABEL[option] }}
                </option>
              </select>
              <Button
                variant="ghost"
                size="sm"
                :disabled="
                  work.isBusy ||
                  !work.ready ||
                  (task.status !== 'done' && openBlockers(task).length > 0)
                "
                @click="toggle(task)"
              >
                {{ task.status === 'done' ? 'Reabrir' : 'Concluir' }}
              </Button>
              <label class="sr-only" :for="`repetir-${task.id}`">
                Repetição de "{{ task.title }}"
              </label>
              <select
                :id="`repetir-${task.id}`"
                :value="task.recurrence?.unit ?? ''"
                :class="fieldClass"
                class="h-8 w-auto text-xs"
                :disabled="work.isBusy || !work.ready"
                @change="
                  setRepeat(
                    task,
                    ($event.target as HTMLSelectElement).value as '' | Recurrence['unit'],
                  )
                "
              >
                <option value="">Não repete</option>
                <option value="day">Todo dia</option>
                <option value="week">Toda semana</option>
                <option value="month">Todo mês</option>
              </select>
              <Button
                variant="ghost"
                size="sm"
                :aria-label="trashLabel(task)"
                :disabled="work.isBusy || !work.ready"
                @click="trash(task)"
              >
                Lixeira
              </Button>
            </div>
            <details class="text-xs" @toggle="onHistoryToggle(task, $event)">
              <summary class="cursor-pointer text-muted-foreground">Histórico</summary>
              <p v-if="historyLoading[task.id]" class="mt-2 text-muted-foreground">
                Carregando histórico…
              </p>
              <p v-else-if="history[task.id] === null" class="mt-2 text-destructive">
                Não foi possível carregar o histórico agora.
              </p>
              <p
                v-else-if="history[task.id] && history[task.id]?.length === 0"
                class="mt-2 text-muted-foreground"
              >
                Ainda não há versões anteriores.
              </p>
              <ol
                v-else-if="history[task.id]"
                class="mt-2 space-y-2"
                :aria-label="`Versões anteriores de ${task.title}`"
              >
                <li
                  v-for="entry in history[task.id]"
                  :key="entry.version"
                  class="flex flex-wrap items-center justify-between gap-2"
                >
                  <span class="flex flex-wrap gap-x-3">
                    <span class="font-medium">Versão {{ entry.version }}</span>
                    <span>{{ entry.title }}</span>
                    <span>{{ STATUS_LABEL[entry.status] }}</span>
                    <span class="text-muted-foreground">{{ whenLabel(entry.updatedAt) }}</span>
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    :disabled="work.isBusy || !work.ready"
                    :aria-label="`Restaurar versão ${entry.version} de &quot;${task.title}&quot;`"
                    @click="restoreVersion(task, entry)"
                  >
                    Restaurar
                  </Button>
                </li>
              </ol>
            </details>
            <p v-if="openBlockers(task).length > 0" class="text-xs text-destructive">
              Bloqueada por:
              {{
                openBlockers(task)
                  .map((blocker) => blocker.title)
                  .join(', ')
              }}
            </p>
            <details class="text-xs">
              <summary class="cursor-pointer text-muted-foreground">
                Dependências ({{ task.blockedBy.length }})
              </summary>
              <fieldset class="mt-2 space-y-1">
                <legend class="sr-only">Tarefas que vêm antes de "{{ task.title }}"</legend>
                <p v-if="dependencyOptions(task).length === 0" class="text-muted-foreground">
                  Não há outras tarefas ativas.
                </p>
                <label
                  v-for="other in dependencyOptions(task)"
                  :key="other.id"
                  class="flex items-center gap-2"
                >
                  <input
                    type="checkbox"
                    :checked="task.blockedBy.includes(other.id)"
                    :disabled="work.isBusy || !work.ready"
                    @change="
                      toggleDependency(task, other.id, ($event.target as HTMLInputElement).checked)
                    "
                  />
                  <span class="truncate">{{ other.title }}</span>
                </label>
              </fieldset>
            </details>
          </article>
        </section>
      </div>

      <div
        v-else-if="view === 'table' && listTasks.length > 0"
        class="overflow-x-auto rounded-lg border border-border bg-card"
      >
        <table class="w-full text-left text-sm">
          <caption class="sr-only">
            Tarefas ativas, editáveis na própria tabela
          </caption>
          <thead class="border-b border-border text-xs text-muted-foreground">
            <tr>
              <th scope="col" class="p-3 font-medium">Tarefa</th>
              <th scope="col" class="p-3 font-medium">Coluna</th>
              <th scope="col" class="p-3 font-medium">Prioridade</th>
              <th scope="col" class="p-3 font-medium">Prazo</th>
              <th scope="col" class="p-3 font-medium">Projeto</th>
              <th scope="col" class="p-3 font-medium"><span class="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="task in listTasks"
              :key="task.id"
              class="border-b border-border last:border-0"
            >
              <td class="p-3">
                <label class="sr-only" :for="`tabela-titulo-${task.id}`"
                  >Título de "{{ task.title }}"</label
                >
                <input
                  :id="`tabela-titulo-${task.id}`"
                  :value="task.title"
                  :maxlength="TITLE_MAX"
                  :class="fieldClass"
                  class="h-8 w-full min-w-48 text-sm"
                  :disabled="work.isBusy || !work.ready"
                  @change="renameTask(task, ($event.target as HTMLInputElement).value)"
                />
              </td>
              <td class="p-3">
                <label class="sr-only" :for="`tabela-coluna-${task.id}`"
                  >Coluna de "{{ task.title }}"</label
                >
                <select
                  :id="`tabela-coluna-${task.id}`"
                  :value="task.status"
                  :class="fieldClass"
                  class="h-8 w-auto text-xs"
                  :disabled="work.isBusy || !work.ready"
                  @change="move(task, ($event.target as HTMLSelectElement).value as TaskStatus)"
                >
                  <option v-for="option in STATUS_OPTIONS" :key="option" :value="option">
                    {{ STATUS_LABEL[option] }}
                  </option>
                </select>
              </td>
              <td class="p-3">
                <label class="sr-only" :for="`tabela-prioridade-${task.id}`"
                  >Prioridade de "{{ task.title }}"</label
                >
                <select
                  :id="`tabela-prioridade-${task.id}`"
                  :value="task.priority"
                  :class="fieldClass"
                  class="h-8 w-auto text-xs"
                  :disabled="work.isBusy || !work.ready"
                  @change="
                    setPriority(task, ($event.target as HTMLSelectElement).value as Priority)
                  "
                >
                  <option v-for="option in PRIORITY_OPTIONS" :key="option" :value="option">
                    {{ PRIORITY_LABEL[option] }}
                  </option>
                </select>
              </td>
              <td class="p-3">
                <label class="sr-only" :for="`tabela-prazo-${task.id}`"
                  >Prazo de "{{ task.title }}"</label
                >
                <input
                  :id="`tabela-prazo-${task.id}`"
                  type="date"
                  :value="task.dueDate ?? ''"
                  :class="fieldClass"
                  class="h-8 w-auto text-xs"
                  :disabled="work.isBusy || !work.ready"
                  @change="setDue(task, ($event.target as HTMLInputElement).value)"
                />
              </td>
              <td class="p-3 text-muted-foreground">
                {{ (task.projectId && projectNames.get(task.projectId)) || 'Nenhum' }}
              </td>
              <td class="p-3">
                <div class="flex flex-wrap items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    :disabled="
                      work.isBusy ||
                      !work.ready ||
                      (task.status !== 'done' && openBlockers(task).length > 0)
                    "
                    @click="toggle(task)"
                  >
                    {{ task.status === 'done' ? 'Reabrir' : 'Concluir' }}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    :aria-label="trashLabel(task)"
                    :disabled="work.isBusy || !work.ready"
                    @click="trash(task)"
                  >
                    Lixeira
                  </Button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <ul
        v-else-if="view !== 'table' && listTasks.length > 0"
        aria-label="Tarefas nesta visão"
        class="divide-y divide-border rounded-lg border border-border bg-card"
      >
        <li
          v-for="task in listTasks"
          :key="task.id"
          class="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
        >
          <div class="min-w-0 space-y-1">
            <p
              class="break-words font-medium"
              :class="task.status === 'done' ? 'line-through opacity-70' : ''"
            >
              {{ task.title }}
            </p>
            <p class="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
              <span>{{ STATUS_LABEL[task.status] }}</span>
              <span>{{ PRIORITY_LABEL[task.priority] }}</span>
              <span v-if="task.projectId && projectNames.get(task.projectId)">{{
                projectNames.get(task.projectId)
              }}</span>
              <span v-if="dueLabel(task)" :class="dueLabel(task)?.tone">{{
                dueLabel(task)?.text
              }}</span>
              <span v-if="task.recurrence">{{ describeRecurrence(task.recurrence) }}</span>
            </p>
            <p v-if="openBlockers(task).length > 0" class="text-xs text-destructive">
              Bloqueada por:
              {{
                openBlockers(task)
                  .map((blocker) => blocker.title)
                  .join(', ')
              }}
            </p>
            <TaskDescription
              :task="task"
              :can-edit="canEdit"
              :busy="work.isBusy || !work.ready"
              @save="saveDescription(task, $event)"
            />
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <label class="sr-only" :for="`mover-${task.id}`">Mover "{{ task.title }}"</label>
            <select
              :id="`mover-${task.id}`"
              :value="task.status"
              :class="fieldClass"
              class="h-8 w-auto text-xs"
              :disabled="work.isBusy || !work.ready"
              @change="move(task, ($event.target as HTMLSelectElement).value as TaskStatus)"
            >
              <option v-for="option in STATUS_OPTIONS" :key="option" :value="option">
                {{ STATUS_LABEL[option] }}
              </option>
            </select>
            <Button
              variant="ghost"
              size="sm"
              :disabled="
                work.isBusy ||
                !work.ready ||
                (task.status !== 'done' && openBlockers(task).length > 0)
              "
              @click="toggle(task)"
            >
              {{ task.status === 'done' ? 'Reabrir' : 'Concluir' }}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              :aria-label="trashLabel(task)"
              :disabled="work.isBusy || !work.ready"
              @click="trash(task)"
            >
              Lixeira
            </Button>
          </div>
        </li>
      </ul>
      <p
        v-else
        class="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground"
      >
        Nenhuma tarefa nesta visão.
      </p>

      <section
        v-if="view === 'board'"
        aria-labelledby="nova-tarefa"
        class="space-y-3 rounded-lg border border-border bg-card p-5"
      >
        <h2 id="nova-tarefa" class="text-base font-semibold">Nova tarefa</h2>
        <form class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" novalidate @submit.prevent="addTask">
          <div class="space-y-1 sm:col-span-2 lg:col-span-2">
            <label for="tarefa-titulo" class="text-sm font-medium">Título</label>
            <input
              id="tarefa-titulo"
              v-model="draftTitle"
              :maxlength="TITLE_MAX"
              :class="fieldClass"
            />
          </div>
          <div class="space-y-1">
            <label for="tarefa-status" class="text-sm font-medium">Coluna</label>
            <select id="tarefa-status" v-model="draftStatus" :class="fieldClass">
              <option v-for="status in STATUS_OPTIONS" :key="status" :value="status">
                {{ STATUS_LABEL[status] }}
              </option>
            </select>
          </div>
          <div class="space-y-1">
            <label for="tarefa-prioridade" class="text-sm font-medium">Prioridade</label>
            <select id="tarefa-prioridade" v-model="draftPriority" :class="fieldClass">
              <option v-for="priority in PRIORITY_OPTIONS" :key="priority" :value="priority">
                {{ PRIORITY_LABEL[priority] }}
              </option>
            </select>
          </div>
          <div class="space-y-1">
            <label for="tarefa-projeto" class="text-sm font-medium">Projeto</label>
            <select id="tarefa-projeto" v-model="draftProject" :class="fieldClass">
              <option value="">Nenhum</option>
              <option v-for="project in activeProjects" :key="project.id" :value="project.id">
                {{ project.title }}
              </option>
            </select>
          </div>
          <div class="space-y-1">
            <label for="tarefa-prazo" class="text-sm font-medium">Prazo</label>
            <input id="tarefa-prazo" v-model="draftDue" type="date" :class="fieldClass" />
          </div>
          <div class="space-y-1">
            <label for="tarefa-estimativa" class="text-sm font-medium">Minutos estimados</label>
            <input
              id="tarefa-estimativa"
              v-model="draftEstimate"
              type="number"
              min="0"
              max="100000"
              inputmode="numeric"
              :class="fieldClass"
            />
          </div>
          <div class="space-y-1">
            <label for="tarefa-repeticao" class="text-sm font-medium">Repetir</label>
            <select id="tarefa-repeticao" v-model="draftRepeat" :class="fieldClass">
              <option value="">Não repete</option>
              <option value="day">{{ describeRecurrence({ unit: 'day', interval: 1 }) }}</option>
              <option value="week">{{ describeRecurrence({ unit: 'week', interval: 1 }) }}</option>
              <option value="month">
                {{ describeRecurrence({ unit: 'month', interval: 1 }) }}
              </option>
            </select>
          </div>
          <div class="space-y-1 sm:col-span-2 lg:col-span-4">
            <label for="tarefa-descricao" class="text-sm font-medium">Descrição</label>
            <textarea
              id="tarefa-descricao"
              v-model="draftDescription"
              rows="3"
              :maxlength="DESCRIPTION_MAX"
              aria-describedby="tarefa-descricao-contagem"
              :class="areaClass"
            />
            <p id="tarefa-descricao-contagem" class="text-xs text-muted-foreground">
              {{ draftDescription.length }} de {{ DESCRIPTION_MAX }} caracteres
            </p>
          </div>
          <div class="flex items-end sm:col-span-2 lg:col-span-4">
            <Button type="submit" :busy="work.isBusy" :disabled="!work.ready"
              >Adicionar tarefa</Button
            >
          </div>
        </form>
        <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
      </section>

      <section
        aria-labelledby="filtros-salvos"
        class="space-y-3 rounded-lg border border-border bg-card p-4"
      >
        <h2 id="filtros-salvos" class="text-sm font-semibold">Filtros salvos</h2>
        <p v-if="savedFilters.length === 0" class="text-xs text-muted-foreground">
          Nenhum filtro salvo neste espaço. Ajuste a visão, a busca, a prioridade ou o projeto e
          salve o filtro.
        </p>
        <ul v-else class="flex flex-wrap gap-2">
          <li v-for="item in savedFilters" :key="item.id" class="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              :aria-label="`Aplicar filtro ${item.name}`"
              @click="applyFilter(item)"
            >
              {{ item.name }}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              :aria-label="`Remover filtro ${item.name}`"
              @click="deleteFilter(item)"
            >
              Remover
            </Button>
          </li>
        </ul>
        <form class="flex flex-wrap items-end gap-2" novalidate @submit.prevent="saveCurrentFilter">
          <div class="space-y-1">
            <label for="filtro-nome" class="text-sm font-medium">Nome do filtro</label>
            <input
              id="filtro-nome"
              v-model="filterName"
              :maxlength="TITLE_MAX"
              :class="fieldClass"
            />
          </div>
          <Button type="submit">Salvar filtro atual</Button>
        </form>
        <p v-if="filterError" role="alert" class="text-sm text-destructive">{{ filterError }}</p>
      </section>
    </template>

    <section v-else aria-labelledby="lixeira" class="space-y-3">
      <h2 id="lixeira" class="text-base font-semibold">Lixeira</h2>
      <p class="text-sm text-muted-foreground">
        Itens enviados para a lixeira podem ser restaurados.
      </p>
      <Skeleton v-if="!work.ready" label="Carregando tarefas…" />
      <p
        v-else-if="trashed.length === 0"
        class="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground"
      >
        A lixeira está vazia.
      </p>
      <ul v-else class="divide-y divide-border rounded-lg border border-border bg-card">
        <li
          v-for="item in trashed"
          :key="item.id"
          class="flex flex-wrap items-center justify-between gap-3 p-4"
        >
          <span class="min-w-0 truncate text-sm">{{ item.title }}</span>
          <Button
            variant="outline"
            size="sm"
            :disabled="work.isBusy || !work.ready"
            @click="restore(item)"
            >Restaurar</Button
          >
        </li>
      </ul>
    </section>
  </div>
</template>
