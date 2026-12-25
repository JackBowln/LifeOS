<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  DESCRIPTION_MAX,
  PRIORITIES,
  TASK_STATUSES,
  TITLE_MAX,
  type Priority,
  type Recurrence,
  type Task,
  type TaskCard,
  type TaskLabel,
  type TaskStatus,
  type TaskVersion,
} from '@lifeos/contracts'
import {
  Bookmark,
  CalendarClock,
  Check,
  Columns3,
  Flag,
  GripVertical,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
  Undo2,
} from 'lucide-vue-next'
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
  taskProgress,
  tasksForView,
  todayIn,
  type CardPlace,
  type TaskView,
} from '@/core/work/work.logic'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useCreateLink, useRecordLink } from '@/core/ui/useRecordLink'
import { columnTitle, overWipLimit, visibleColumns } from '@/core/work/board-columns'
import { useBoardDrag, type DragMode } from './board-drag'
import {
  filtersOfSpace,
  removeFilter,
  saveFilter,
  type TaskScreenState,
} from '@/core/work/saved-filters'
import BoardColumnsPanel from './BoardColumnsPanel.vue'
import DropMarker from './DropMarker.vue'
import AttachmentThumb from '@/core/attachments/AttachmentThumb.vue'
import { useToastStore } from '@/core/ui/toast.store'
import TaskCardDetails from './TaskCardDetails.vue'
import TaskDescription from './TaskDescription.vue'
import { LABEL_TONE } from './task-labels'
import {
  CARD_FIELD_KEYS,
  CARD_PREFS_KEY,
  parseCardPrefs,
  type CardFieldKey,
} from './kanban-card-prefs'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { areaClass, compactFieldClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
  tabListClass,
} from '@/shared/ui/section.variants'

useWorkspaceData()
const work = useWorkStore()
const toast = useToastStore()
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
  { key: 'cover', label: 'Capa' },
  { key: 'labels', label: 'Etiquetas' },
  { key: 'priority', label: 'Prioridade' },
  { key: 'project', label: 'Projeto' },
  { key: 'due', label: 'Prazo' },
  { key: 'recurrence', label: 'Recorrência' },
  { key: 'progress', label: 'Progresso' },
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
  cards: (status) => columns.value[status].map((task) => task.id),
  enabled: () => canEdit.value && work.ready && !work.isBusy,
  onDrop: dropOn,
})
const drag = board.state
/** O que é preciso para desfazer o último movimento: a coluna, a posição e os vizinhos de antes. */
const lastMove = ref<{
  taskId: string
  from: TaskStatus
  order: number | null
  place: CardPlace
} | null>(null)

function isOver(status: TaskStatus): boolean {
  return drag.value !== null && drag.value.over === status && drag.value.over !== drag.value.from
}

/** Mostra a prévia antes deste cartão (ou no fim da coluna, com nulo), se soltar ali muda algo. */
function dropsBefore(status: TaskStatus, taskId: string | null): boolean {
  const current = drag.value
  if (!current?.moving || current.over !== status || current.taskId === taskId) return false
  if (current.over === current.from && current.index === current.fromIndex) return false
  const others = columns.value[status].filter((task) => task.id !== current.taskId)
  return (others[current.index]?.id ?? null) === taskId
}

function titleOf(status: TaskStatus): string {
  const column = preferences.prefs.boardColumns.find((item) => item.status === status)
  return column ? columnTitle(column) : STATUS_LABEL[status]
}

const dragAnnouncement = computed(() =>
  drag.value?.mode === 'keyboard'
    ? `Destino: ${titleOf(drag.value.over)}, posição ${drag.value.index + 1}. Espaço solta, Esc cancela.`
    : '',
)

function onHandleDown(event: PointerEvent, task: Task): void {
  if (!canEdit.value || !work.ready || work.isBusy) return
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  board.begin(task.id, task.status, 'pointer', { x: event.clientX, y: event.clientY })
}

/** Pelo teclado o destino pode estar fora da tela. */
async function showTarget(): Promise<void> {
  await nextTick()
  document.querySelector('[data-previa]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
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
    void showTarget()
  } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault()
    board.shift(event.key === 'ArrowUp' ? -1 : 1)
    void showTarget()
  } else if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault()
    void board.finish('keyboard')
  } else if (event.key === 'Escape') {
    event.preventDefault()
    board.cancel()
  }
}

function focusHandle(taskId: string): void {
  document.querySelector<HTMLElement>(`[data-cartao="${taskId}"] [data-alca]`)?.focus()
}

/** Solta o cartão no lugar escolhido. Sem atualização antecipada: se a gravação falhar, ele não muda. */
async function dropOn(
  taskId: string,
  status: TaskStatus,
  place: CardPlace,
  mode: DragMode,
): Promise<void> {
  // O cartão é redesenhado quando a mudança chega, antes ou depois do fim da gravação: o foco volta nos dois.
  const stop =
    mode === 'keyboard'
      ? watch(
          () => work.tasks,
          () => focusHandle(taskId),
          { flush: 'post', once: true },
        )
      : null
  await placeCard(taskId, status, place)
  if (listError.value) stop?.()
  if (mode === 'keyboard') {
    await nextTick()
    focusHandle(taskId)
  }
}

async function placeCard(taskId: string, status: TaskStatus, place: CardPlace): Promise<void> {
  const task = work.tasks.find((item) => item.id === taskId)
  if (!task) return
  const from = task.status
  const column = groupByStatus(work.tasks)[from]
  const index = column.findIndex((item) => item.id === taskId)
  const before = {
    beforeId: column[index + 1]?.id ?? null,
    afterId: column[index - 1]?.id ?? null,
  }
  await move(task, status, place)
  const recurring = Boolean(task.recurrence) && (from === 'done' || status === 'done')
  lastMove.value =
    listError.value === null && !recurring
      ? { taskId, from, order: task.order, place: before }
      : null
}

/** Desfaz o último movimento. Tarefa repetida fica de fora: concluir gera a próxima ocorrência. */
async function undoMove(): Promise<void> {
  const last = lastMove.value
  if (!last) return
  lastMove.value = null
  const task = work.tasks.find((item) => item.id === last.taskId)
  if (!task) return
  await run(
    () =>
      task.status === last.from
        ? work.placeTask(task, last.from, last.place)
        : work.undoColumnMove(task, last.from, last.order),
    'Movimento desfeito.',
  )
}

/** Opções do menu "Mover" que mudam só a posição na coluna. */
type Nudge = 'top' | 'up' | 'down'

function onMoveSelect(task: Task, select: HTMLSelectElement): void {
  const { value } = select
  // As opções de posição são ações: o menu volta a mostrar a coluna.
  select.value = task.status
  if (value !== 'top' && value !== 'up' && value !== 'down') {
    void move(task, value as TaskStatus)
    return
  }
  const others = columns.value[task.status].filter((item) => item.id !== task.id)
  const index = columns.value[task.status].findIndex((item) => item.id === task.id)
  const target = ({ top: 0, up: index - 1, down: index + 1 } satisfies Record<Nudge, number>)[value]
  void placeCard(task.id, task.status, {
    beforeId: others[target]?.id ?? null,
    afterId: others[target - 1]?.id ?? null,
  })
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

function move(task: Task, status: TaskStatus, place?: CardPlace): Promise<void> {
  if (status === 'done' && task.status !== 'done' && openBlockers(task).length > 0) {
    listError.value = `Conclua antes: ${openBlockers(task)
      .map((item) => item.title)
      .join(', ')}.`
    return Promise.resolve()
  }
  const success =
    status === 'done' && task.status !== 'done' && task.recurrence
      ? completionMessage(task)
      : status === task.status
        ? 'Ordem atualizada.'
        : `Movida para "${STATUS_LABEL[status]}".`
  return run(
    () => (place ? work.placeTask(task, status, place) : work.moveTask(task, status)),
    success,
  )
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

/** Vindo da busca (ADR-111): mostra a tarefa sem filtros, no quadro ou, com a coluna oculta, na lista. */
const foundId = ref<string | null>(null)
useRecordLink(
  'tarefa',
  () => work.ready,
  async (id) => {
    listError.value = null
    const task = work.tasks.find((item) => item.id === id && item.state === 'active')
    if (!task) {
      listError.value = 'Essa tarefa não está mais neste espaço.'
      return
    }
    query.value = ''
    priorityFilter.value = 'all'
    projectFilter.value = 'all'
    view.value = boardColumns.value.some((column) => column.status === task.status)
      ? 'board'
      : 'list'
    foundId.value = id
    await nextTick()
    const target = document.querySelector<HTMLElement>(`[data-cartao="${CSS.escape(id)}"]`)
    target?.scrollIntoView({ block: 'center', inline: 'center' })
    target?.focus({ preventScroll: true })
  },
)

/** Rótulo do botão de lixeira: inclui o título entre aspas, para leitores de tela e testes. */
function trashLabel(task: Task): string {
  return `Enviar "${task.title}" para a lixeira`
}

async function trash(task: Task): Promise<void> {
  feedback.value = null
  listError.value = null
  await toast.removeWithUndo(task, {
    store: work,
    list: () => work.tasks,
    remove: () => work.trashTask(task),
    restore: work.restoreTask,
    removed: 'Tarefa enviada para a lixeira.',
    restored: 'Tarefa restaurada.',
  })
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

/** Etiquetas em uso no espaço, uma por nome. */
const knownLabels = computed<TaskLabel[]>(() => [
  ...new Map(
    work.tasks.flatMap((task) => task.labels).map((label) => [label.name, label]),
  ).values(),
])

/** Usa a versão atual da tarefa: o envio da capa demora e ela pode ter mudado no meio. */
async function saveCard(
  taskId: string,
  changes: Partial<TaskCard>,
  success: string,
): Promise<boolean> {
  const task = work.tasks.find((item) => item.id === taskId)
  if (!task) return false
  await run(() => work.setCard(task, changes), success)
  return listError.value === null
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

/** Leva ao formulário de nova tarefa, que fica abaixo do quadro. */
useCreateLink(
  () => work.ready,
  () => {
    view.value = 'board'
    return 'tarefa-titulo'
  },
)

async function goToNewTask(): Promise<void> {
  view.value = 'board'
  await nextTick()
  document.getElementById('tarefa-titulo')?.focus()
}

const STATUS_OPTIONS = TASK_STATUSES
const PRIORITY_OPTIONS = PRIORITIES
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Tarefas"
      description="Kanban, lista e visões por prazo, com lixeira. Tudo fica salvo no seu espaço."
    >
      <template #actions>
        <span class="text-sm text-muted-foreground">Espaço: {{ spaces.activeSpace?.name }}</span>
        <Button size="sm" @click="goToNewTask">
          <Plus class="size-4" aria-hidden="true" />
          Nova tarefa
        </Button>
      </template>
    </PageHeader>

    <div :class="tabListClass" role="tablist" aria-label="Visões de tarefas">
      <Button
        v-for="option in TASK_VIEWS"
        :key="option"
        role="tab"
        :aria-selected="view === option"
        variant="tab"
        size="sm"
        @click="view = option"
      >
        {{ TASK_VIEW_LABEL[option] }}
      </Button>
      <Button
        role="tab"
        :aria-selected="view === 'trash'"
        variant="tab"
        size="sm"
        @click="view = 'trash'"
      >
        Lixeira ({{ trashed.length }})
      </Button>
    </div>

    <p v-if="work.error" role="alert" class="text-sm text-destructive">{{ work.error }}</p>
    <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>
    <Button v-if="lastMove && view === 'board'" variant="outline" size="sm" @click="undoMove">
      <Undo2 class="size-4" aria-hidden="true" />
      Desfazer movimento
    </Button>
    <p v-if="listError" role="alert" class="text-sm text-destructive">{{ listError }}</p>

    <template v-if="view !== 'trash'">
      <section
        aria-labelledby="filtros"
        class="grid grid-cols-2 items-end gap-3"
        :class="
          view === 'board'
            ? 'md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_auto]'
            : 'md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]'
        "
      >
        <h2 id="filtros" class="sr-only">Filtros</h2>
        <div class="col-span-2 space-y-1 md:col-span-1">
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
        <Button
          v-if="view === 'board'"
          variant="outline"
          class="col-span-2 md:col-span-1"
          aria-controls="colunas-quadro"
          :aria-expanded="showColumns"
          @click="showColumns = !showColumns"
        >
          <Columns3 class="size-4" aria-hidden="true" />
          Colunas do quadro
        </Button>
      </section>

      <template v-if="view === 'board'">
        <BoardColumnsPanel v-if="showColumns" id="colunas-quadro" />
        <p v-if="!canEdit" class="text-sm text-muted-foreground">
          Você pode ver este espaço, mas não mover tarefas.
        </p>
        <p v-if="hiddenTasks > 0" class="text-sm text-muted-foreground">
          {{ hiddenTasks }} tarefa(s) em colunas ocultas, fora do quadro.
        </p>
        <p class="sr-only" aria-live="polite">{{ dragAnnouncement }}</p>
      </template>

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
        class="relative grid gap-3 overflow-x-auto md:grid-cols-5"
      >
        <section
          v-for="column in boardColumns"
          :key="column.status"
          :aria-labelledby="`coluna-${column.status}`"
          :data-status="column.status"
          class="flex min-w-44 flex-col gap-2 rounded-2xl px-1 pb-3"
          :class="isOver(column.status) ? 'ring-2 ring-ring' : ''"
        >
          <span
            aria-hidden="true"
            class="h-1 shrink-0 rounded-full"
            :class="COLOR_BAR[column.color]"
          />
          <h2
            :id="`coluna-${column.status}`"
            class="flex min-w-0 items-center justify-between gap-2 px-1 text-sm font-semibold"
          >
            <span class="min-w-0 break-words">{{ columnTitle(column) }}</span>
            <span class="text-sm font-normal text-muted-foreground tabular-nums"
              >{{ columns[column.status].length
              }}{{ column.wipLimit ? ` / ${column.wipLimit}` : '' }}</span
            >
          </h2>
          <p
            v-if="overWipLimit(columns[column.status].length, column.wipLimit)"
            class="text-xs text-warning"
          >
            Acima do limite de {{ column.wipLimit }} em andamento
          </p>
          <p
            v-if="columns[column.status].length === 0 && !isOver(column.status)"
            class="px-1 py-4 text-sm text-muted-foreground"
          >
            Vazia
          </p>
          <TransitionGroup
            tag="div"
            :css="false"
            move-class="transition-transform duration-150 motion-reduce:transition-none"
            class="flex flex-col"
          >
            <div
              v-for="(task, position) in columns[column.status]"
              :key="task.id"
              :data-cartao="task.id"
              :tabindex="foundId === task.id ? -1 : undefined"
              class="pb-2 outline-none"
              @blur="foundId = null"
            >
              <DropMarker :active="dropsBefore(column.status, task.id)" />
              <article
                class="rounded-xl border border-transparent bg-card text-sm dark:border-border transition-[opacity,transform] duration-150 motion-reduce:transition-none"
                :class="[
                  cardPrefs.density === 'compact' ? 'space-y-1 p-2' : 'space-y-2 p-2.5',
                  liftClass(task),
                  foundId === task.id ? 'ring-2 ring-ring' : '',
                ]"
                :data-arrasto="dragStateOf(task)"
              >
                <AttachmentThumb
                  v-if="cardPrefs.fields.cover && task.cover"
                  :attachment="task.cover"
                  :alt="`Capa de ${task.title}`"
                />
                <ul
                  v-if="cardPrefs.fields.labels && task.labels.length > 0"
                  class="flex flex-wrap gap-1"
                  aria-label="Etiquetas"
                >
                  <li
                    v-for="label in task.labels"
                    :key="label.name"
                    class="max-w-full break-words rounded-sm border border-current px-1.5 text-xs font-medium"
                    :class="LABEL_TONE[label.color]"
                  >
                    {{ label.name }}
                  </li>
                </ul>
                <div class="flex items-start gap-1">
                  <button
                    type="button"
                    class="-ml-1.5 grid size-6 shrink-0 touch-none place-items-center rounded-md pointer-coarse:-my-1.5 pointer-coarse:size-9 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                    :disabled="!canEdit || !work.ready || work.isBusy"
                    data-alca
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
                    :class="task.status === 'done' ? 'text-muted-foreground line-through' : ''"
                  >
                    {{ task.title }}
                  </h3>
                </div>
                <p
                  v-if="CARD_FIELD_KEYS.some((key) => cardPrefs.fields[key])"
                  class="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"
                >
                  <span
                    v-if="cardPrefs.fields.priority && task.priority !== 'none'"
                    class="inline-flex items-center gap-1"
                  >
                    <Flag class="size-3.5 shrink-0" aria-hidden="true" />{{
                      PRIORITY_LABEL[task.priority]
                    }}
                  </span>
                  <span
                    v-if="
                      cardPrefs.fields.project && task.projectId && projectNames.get(task.projectId)
                    "
                    >{{ projectNames.get(task.projectId) }}</span
                  >
                  <span
                    v-if="cardPrefs.fields.due && dueLabel(task)"
                    class="inline-flex items-start gap-1 font-medium"
                    :class="dueLabel(task)?.tone"
                  >
                    <CalendarClock class="mt-px size-3.5 shrink-0" aria-hidden="true" />
                    <span>{{ dueLabel(task)?.text }}</span>
                  </span>
                  <span
                    v-if="cardPrefs.fields.recurrence && task.recurrence"
                    class="inline-flex items-center gap-1"
                  >
                    <Repeat class="size-3.5 shrink-0" aria-hidden="true" />{{
                      describeRecurrence(task.recurrence)
                    }}</span
                  >
                </p>
                <div
                  v-if="cardPrefs.fields.progress && taskProgress(task)"
                  class="flex items-center gap-2 text-xs text-muted-foreground"
                >
                  <div
                    role="progressbar"
                    class="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    :aria-valuenow="taskProgress(task)?.percent"
                    :aria-valuetext="taskProgress(task)?.text"
                    :aria-label="`Progresso de ${task.title}`"
                  >
                    <div
                      class="h-full bg-primary"
                      :style="{ width: `${taskProgress(task)?.percent ?? 0}%` }"
                    />
                  </div>
                  <span class="tabular-nums">{{ taskProgress(task)?.text }}</span>
                </div>
                <p v-if="openBlockers(task).length > 0" class="text-xs text-destructive">
                  Bloqueada por:
                  {{
                    openBlockers(task)
                      .map((blocker) => blocker.title)
                      .join(', ')
                  }}
                </p>
                <div class="flex flex-wrap items-center gap-1.5">
                  <label class="sr-only" :for="`mover-${task.id}`">Mover "{{ task.title }}"</label>
                  <select
                    :id="`mover-${task.id}`"
                    :value="task.status"
                    :class="compactFieldClass"
                    class="flex-1 basis-28"
                    :disabled="work.isBusy || !work.ready || !canEdit"
                    @change="onMoveSelect(task, $event.target as HTMLSelectElement)"
                  >
                    <optgroup label="Coluna">
                      <option v-for="option in STATUS_OPTIONS" :key="option" :value="option">
                        {{ STATUS_LABEL[option] }}
                      </option>
                    </optgroup>
                    <optgroup label="Posição na coluna">
                      <option value="top" :disabled="position === 0">Levar ao topo</option>
                      <option value="up" :disabled="position === 0">Subir</option>
                      <option
                        value="down"
                        :disabled="position === columns[column.status].length - 1"
                      >
                        Descer
                      </option>
                    </optgroup>
                  </select>
                  <Button
                    variant="outline"
                    size="sm"
                    class="flex-1"
                    :disabled="
                      work.isBusy ||
                      !work.ready ||
                      (task.status !== 'done' && openBlockers(task).length > 0)
                    "
                    @click="toggle(task)"
                  >
                    <RotateCcw v-if="task.status === 'done'" class="size-4" aria-hidden="true" />
                    <Check v-else class="size-4" aria-hidden="true" />
                    {{ task.status === 'done' ? 'Reabrir' : 'Concluir' }}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title="Lixeira"
                    :aria-label="trashLabel(task)"
                    :disabled="work.isBusy || !work.ready"
                    @click="trash(task)"
                  >
                    <Trash2 class="size-4" aria-hidden="true" />
                  </Button>
                </div>
                <div class="flex flex-wrap gap-x-3 text-xs">
                  <TaskDescription
                    class="contents"
                    :task="task"
                    :can-edit="canEdit"
                    :busy="work.isBusy || !work.ready"
                    @save="saveDescription(task, $event)"
                  />
                  <TaskCardDetails
                    :task="task"
                    :known-labels="knownLabels"
                    :can-edit="canEdit"
                    :busy="work.isBusy || !work.ready"
                    :save="(changes, success) => saveCard(task.id, changes, success)"
                  />
                  <details class="open:basis-full">
                    <summary class="cursor-pointer py-1 text-muted-foreground">Repetição</summary>
                    <label class="sr-only" :for="`repetir-${task.id}`">
                      Repetição de "{{ task.title }}"
                    </label>
                    <select
                      :id="`repetir-${task.id}`"
                      :value="task.recurrence?.unit ?? ''"
                      :class="compactFieldClass"
                      class="mt-2 w-full"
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
                  </details>
                  <details class="open:basis-full">
                    <summary class="cursor-pointer py-1 text-muted-foreground">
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
                            toggleDependency(
                              task,
                              other.id,
                              ($event.target as HTMLInputElement).checked,
                            )
                          "
                        />
                        <span class="truncate">{{ other.title }}</span>
                      </label>
                    </fieldset>
                  </details>
                  <details class="open:basis-full" @toggle="onHistoryToggle(task, $event)">
                    <summary class="cursor-pointer py-1 text-muted-foreground">Histórico</summary>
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
                          <span class="text-muted-foreground">{{
                            whenLabel(entry.updatedAt)
                          }}</span>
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
                </div>
              </article>
            </div>
          </TransitionGroup>
          <DropMarker :active="dropsBefore(column.status, null)" />
        </section>
      </div>

      <div
        v-else-if="view === 'table' && listTasks.length > 0"
        class="relative overflow-x-auto"
        :class="sectionClass"
      >
        <table class="w-full text-left text-sm">
          <caption class="sr-only">
            Tarefas ativas, editáveis na própria tabela
          </caption>
          <thead class="border-b border-border text-sm">
            <tr>
              <th scope="col" class="py-2 pr-3 font-medium">Tarefa</th>
              <th scope="col" class="py-2 pr-3 font-medium">Coluna</th>
              <th scope="col" class="py-2 pr-3 font-medium">Prioridade</th>
              <th scope="col" class="py-2 pr-3 font-medium">Prazo</th>
              <th scope="col" class="py-2 pr-3 font-medium">Projeto</th>
              <th scope="col" class="py-2 pr-3 font-medium"><span class="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="task in listTasks"
              :key="task.id"
              class="border-b border-border last:border-0"
            >
              <td class="py-2 pr-3">
                <label class="sr-only" :for="`tabela-titulo-${task.id}`"
                  >Título de "{{ task.title }}"</label
                >
                <input
                  :id="`tabela-titulo-${task.id}`"
                  :value="task.title"
                  :maxlength="TITLE_MAX"
                  :class="compactFieldClass"
                  class="w-full min-w-48"
                  :disabled="work.isBusy || !work.ready"
                  @change="renameTask(task, ($event.target as HTMLInputElement).value)"
                />
              </td>
              <td class="py-2 pr-3">
                <label class="sr-only" :for="`tabela-coluna-${task.id}`"
                  >Coluna de "{{ task.title }}"</label
                >
                <select
                  :id="`tabela-coluna-${task.id}`"
                  :value="task.status"
                  :class="compactFieldClass"
                  :disabled="work.isBusy || !work.ready"
                  @change="move(task, ($event.target as HTMLSelectElement).value as TaskStatus)"
                >
                  <option v-for="option in STATUS_OPTIONS" :key="option" :value="option">
                    {{ STATUS_LABEL[option] }}
                  </option>
                </select>
              </td>
              <td class="py-2 pr-3">
                <label class="sr-only" :for="`tabela-prioridade-${task.id}`"
                  >Prioridade de "{{ task.title }}"</label
                >
                <select
                  :id="`tabela-prioridade-${task.id}`"
                  :value="task.priority"
                  :class="compactFieldClass"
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
              <td class="py-2 pr-3">
                <label class="sr-only" :for="`tabela-prazo-${task.id}`"
                  >Prazo de "{{ task.title }}"</label
                >
                <input
                  :id="`tabela-prazo-${task.id}`"
                  type="date"
                  :value="task.dueDate ?? ''"
                  :class="compactFieldClass"
                  :disabled="work.isBusy || !work.ready"
                  @change="setDue(task, ($event.target as HTMLInputElement).value)"
                />
              </td>
              <td class="py-2 pr-3 text-muted-foreground">
                {{ (task.projectId && projectNames.get(task.projectId)) || 'Nenhum' }}
              </td>
              <td class="py-2 pr-3">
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
        :class="[sectionClass, ruledListClass]"
      >
        <li
          v-for="task in listTasks"
          :key="task.id"
          :data-cartao="task.id"
          :tabindex="foundId === task.id ? -1 : undefined"
          class="flex flex-wrap items-center justify-between gap-3 py-3 text-sm outline-none"
          :class="foundId === task.id ? 'bg-accent text-accent-foreground' : ''"
          @blur="foundId = null"
        >
          <div class="min-w-0 space-y-1">
            <p
              class="break-words font-medium"
              :class="task.status === 'done' ? 'text-muted-foreground line-through' : ''"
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
              :class="compactFieldClass"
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
      <div v-else :class="[sectionClass, emptyClass]">
        <p>Nenhuma tarefa nesta visão.</p>
        <Button variant="outline" size="sm" @click="goToNewTask">
          <Plus class="size-4" aria-hidden="true" />
          Nova tarefa
        </Button>
      </div>

      <section
        v-if="view === 'board'"
        aria-labelledby="exibicao-cartoes"
        class="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm"
      >
        <h2 id="exibicao-cartoes" class="sr-only">Exibição dos cartões</h2>
        <div class="flex items-center gap-2">
          <label for="densidade-cartoes">Densidade dos cartões</label>
          <select id="densidade-cartoes" v-model="cardPrefs.density" :class="compactFieldClass">
            <option value="comfortable">Confortável</option>
            <option value="compact">Compacta</option>
          </select>
        </div>
        <fieldset>
          <legend class="float-left mr-3">Campos no cartão:</legend>
          <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label
              v-for="field in CARD_FIELD_OPTIONS"
              :key="field.key"
              class="flex items-center gap-1.5"
            >
              <input
                v-model="cardPrefs.fields[field.key]"
                type="checkbox"
                class="size-4 accent-primary"
              />
              {{ field.label }}
            </label>
          </div>
        </fieldset>
        <p id="arrastar-ajuda" class="basis-full text-muted-foreground">
          Pelo teclado: foque o ícone de arrastar, aperte Espaço, escolha a coluna e a posição com
          as setas e aperte Espaço para soltar. Esc cancela.
        </p>
      </section>

      <section
        v-if="view === 'board'"
        aria-labelledby="nova-tarefa"
        :class="sectionClass"
        class="space-y-4"
      >
        <h2 id="nova-tarefa" :class="sectionTitleClass"><Plus aria-hidden="true" />Nova tarefa</h2>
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

      <section aria-labelledby="filtros-salvos" :class="sectionClass" class="space-y-4">
        <h2 id="filtros-salvos" :class="sectionTitleClass">
          <Bookmark aria-hidden="true" />Filtros salvos
        </h2>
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
          <Button type="submit" variant="outline">Salvar filtro atual</Button>
        </form>
        <p v-if="filterError" role="alert" class="text-sm text-destructive">{{ filterError }}</p>
      </section>
    </template>

    <section v-else aria-labelledby="lixeira" :class="sectionClass" class="space-y-4">
      <h2 id="lixeira" :class="sectionTitleClass"><Trash2 aria-hidden="true" />Lixeira</h2>
      <p class="text-sm text-muted-foreground">
        Itens enviados para a lixeira podem ser restaurados.
      </p>
      <Skeleton v-if="!work.ready" label="Carregando tarefas…" />
      <p v-else-if="trashed.length === 0" :class="emptyClass">A lixeira está vazia.</p>
      <ul v-else :class="ruledListClass">
        <li
          v-for="item in trashed"
          :key="item.id"
          class="flex flex-wrap items-center justify-between gap-3 py-3"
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
