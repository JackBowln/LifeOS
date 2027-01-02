<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import {
  PRIORITIES,
  TASK_STATUSES,
  TITLE_MAX,
  type Priority,
  type Task,
  type TaskStatus,
} from '@lifeos/contracts'
import { Bookmark, GripVertical, Plus, SlidersHorizontal, Trash2, Undo2 } from 'lucide-vue-next'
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
  tasksForView,
  todayIn,
  type CardPlace,
  type TaskView,
} from '@/core/work/work.logic'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { outbox } from '@/core/offline/outbox'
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
import { useToastStore } from '@/core/ui/toast.store'
import TaskCard from './TaskCard.vue'
import TaskCreateSheet from './TaskCreateSheet.vue'
import TaskSheet from './TaskSheet.vue'
import { completionMessage } from './task-messages'
import { CARD_PREFS_KEY, parseCardPrefs, type CardFieldKey } from './kanban-card-prefs'
import PageHeader from '@/shared/ui/PageHeader.vue'
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { compactFieldClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
  tabListClass,
} from '@/shared/ui/section.variants'
import { dateText } from '@/shared/lib/format'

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

const feedback = ref<string | null>(null)
const showDisplay = ref(false)
const createSheet = useTemplateRef('createSheet')
const taskSheet = useTemplateRef('taskSheet')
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
/** No celular, uma coluna por vez (ADR-135). */
const chosenColumn = ref<TaskStatus>('todo')
const phoneColumn = computed(
  () =>
    boardColumns.value.find((column) => column.status === chosenColumn.value)?.status ??
    boardColumns.value[0]?.status,
)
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
// Pelo teclado, em tela estreita, a coluna de destino precisa aparecer.
watch(
  () => drag.value?.over,
  (status) => {
    if (status) chosenColumn.value = status
  },
)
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

const MENU = '[aria-haspopup="menu"]'

/**
 * Move e devolve o foco ao controle usado. O cartão é redesenhado quando a mudança chega, antes ou
 * depois do fim da gravação: o foco volta nos dois.
 */
async function keepingFocus(
  taskId: string,
  control: string,
  action: () => Promise<void>,
): Promise<void> {
  const focus = () =>
    document.querySelector<HTMLElement>(`[data-cartao="${taskId}"] ${control}`)?.focus()
  const stop = watch(() => work.tasks, focus, { flush: 'post', once: true })
  await action()
  if (listError.value) stop()
  await nextTick()
  focus()
}

/** Solta o cartão no lugar escolhido. Sem atualização antecipada: se a gravação falhar, ele não muda. */
function dropOn(
  taskId: string,
  status: TaskStatus,
  place: CardPlace,
  mode: DragMode,
): Promise<void> {
  const action = () => placeCard(taskId, status, place)
  return mode === 'keyboard' ? keepingFocus(taskId, '[data-alca]', action) : action()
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

/** Mudanças de lugar na coluna que fazem sentido para este cartão. */
function placeItems(task: Task) {
  const column = columns.value[task.status]
  const others = column.filter((item) => item.id !== task.id)
  const index = column.findIndex((item) => item.id === task.id)
  const item = (label: string, target: number) => ({
    label,
    run: () =>
      keepingFocus(task.id, MENU, () =>
        placeCard(task.id, task.status, {
          beforeId: others[target]?.id ?? null,
          afterId: others[target - 1]?.id ?? null,
        }),
      ),
  })
  return [
    ...(index > 0 ? [item('Levar ao topo', 0), item('Subir', index - 1)] : []),
    ...(index < column.length - 1 ? [item('Descer', index + 1)] : []),
  ]
}

const trashItem = (task: Task) => ({
  label: 'Enviar para a lixeira',
  icon: Trash2,
  destructive: true,
  run: () => trash(task),
})

/** Menu da folha: a coluna já é um campo dela. */
const sheetMenu = (task: Task) => [
  ...(view.value === 'board' ? placeItems(task) : []),
  trashItem(task),
]

/** Menu "…" do cartão e da linha. */
const cardMenu = (task: Task) => [
  ...TASK_STATUSES.filter((status) => status !== task.status).map((status) => ({
    label: `Mover para ${STATUS_LABEL[status]}`,
    run: () => keepingFocus(task.id, MENU, () => move(task, status)),
  })),
  ...sheetMenu(task),
]

const isPending = (task: Task) =>
  outbox.find(`workspaces/${task.workspaceId}/tasks`, task.id)?.status === 'pending'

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

/** Mostra a coluna que recebeu a tarefa. */
function onCreated(status: TaskStatus): void {
  listError.value = null
  feedback.value = 'Tarefa criada.'
  chosenColumn.value = status
}

async function run(action: () => Promise<boolean>, success: string): Promise<void> {
  feedback.value = null
  listError.value = null
  if (await action()) feedback.value = success
  else listError.value = work.actionError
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

/** Vindo da busca (ADR-111): abre a folha, com a tarefa à vista atrás dela, sem filtros. */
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
    chosenColumn.value = task.status
    view.value = boardColumns.value.some((column) => column.status === task.status)
      ? 'board'
      : 'list'
    await nextTick()
    const target = document.querySelector<HTMLElement>(`[data-cartao="${CSS.escape(id)}"]`)
    target?.scrollIntoView({ block: 'center', inline: 'center' })
    // Ao fechar, a folha devolve o foco a quem o tinha.
    target?.querySelector<HTMLElement>('[data-abrir]')?.focus({ preventScroll: true })
    taskSheet.value?.open(id)
  },
)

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

/** Edição na tabela: cada campo grava sozinho ao sair do controle (evento change). */
function setPriority(task: Task, value: Priority): Promise<void> {
  return run(() => work.updateTask(task, { priority: value }), 'Prioridade atualizada.')
}

function setDue(task: Task, value: string): Promise<void> {
  return run(() => work.updateTask(task, { dueDate: value || null }), 'Prazo atualizado.')
}

function dueLabel(task: Task): { text: string; tone: string } | null {
  const state = dueStateOf(task, today.value)
  if (state === 'overdue')
    return { text: `Atrasada: ${dateText(task.dueDate!)}`, tone: 'text-destructive' }
  if (state === 'today') return { text: 'Vence hoje', tone: 'text-foreground' }
  if (state === 'upcoming' && task.dueDate)
    return { text: `Prazo ${dateText(task.dueDate!)}`, tone: 'text-muted-foreground' }
  return null
}

useCreateLink(
  () => work.ready,
  async () => {
    // Vindo de outra tela, os dados já estão prontos antes de a folha existir.
    await nextTick()
    createSheet.value?.open()
    // A própria folha põe o foco no título.
    return null
  },
)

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
        <Button v-if="canEdit" size="sm" @click="createSheet?.open()">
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
        class="grid grid-cols-6 items-end gap-3 md:grid-cols-[minmax(0,1.6fr)_auto_minmax(0,1fr)_minmax(0,1fr)]"
      >
        <h2 id="filtros" class="sr-only">Filtros</h2>
        <div class="col-span-4 space-y-1 md:col-span-1">
          <label for="busca-tarefas" class="text-sm font-medium">Buscar</label>
          <input
            id="busca-tarefas"
            v-model="query"
            type="search"
            placeholder="Título ou descrição"
            :class="fieldClass"
          />
        </div>
        <Button
          variant="outline"
          class="col-span-2 md:col-span-1"
          aria-controls="exibir-tarefas"
          :aria-expanded="showDisplay"
          @click="showDisplay = !showDisplay"
        >
          <SlidersHorizontal class="size-4" aria-hidden="true" />
          Exibir
        </Button>
        <div class="col-span-3 space-y-1 md:col-span-1">
          <label for="filtro-prioridade" class="text-sm font-medium">Prioridade</label>
          <select id="filtro-prioridade" v-model="priorityFilter" :class="fieldClass">
            <option value="all">Todas</option>
            <option v-for="priority in PRIORITY_OPTIONS" :key="priority" :value="priority">
              {{ PRIORITY_LABEL[priority] }}
            </option>
          </select>
        </div>
        <div class="col-span-3 space-y-1 md:col-span-1">
          <label for="filtro-projeto" class="text-sm font-medium">Projeto</label>
          <select id="filtro-projeto" v-model="projectFilter" :class="fieldClass">
            <option value="all">Todos</option>
            <option v-for="project in activeProjects" :key="project.id" :value="project.id">
              {{ project.title }}
            </option>
          </select>
        </div>
      </section>

      <div v-if="showDisplay" id="exibir-tarefas" class="space-y-3">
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
          <form
            class="flex flex-wrap items-end gap-2"
            novalidate
            @submit.prevent="saveCurrentFilter"
          >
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
        <section
          v-if="view === 'board'"
          aria-labelledby="exibicao-cartoes"
          :class="sectionClass"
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
        </section>
        <BoardColumnsPanel v-if="view === 'board'" />
      </div>

      <template v-if="view === 'board'">
        <p
          id="arrastar-ajuda"
          class="text-sm text-muted-foreground"
          :class="showDisplay ? '' : 'hidden'"
        >
          Pelo teclado: foque o ícone de arrastar, aperte Espaço, escolha a coluna e a posição com
          as setas e aperte Espaço para soltar. Esc cancela.
        </p>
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

      <template v-else-if="view === 'board'">
        <div :class="tabListClass" class="md:hidden" role="tablist" aria-label="Coluna à vista">
          <Button
            v-for="column in boardColumns"
            :key="column.status"
            role="tab"
            :aria-selected="phoneColumn === column.status"
            variant="tab"
            size="sm"
            class="shrink-0"
            @click="chosenColumn = column.status"
          >
            {{ columnTitle(column) }} ({{ columns[column.status].length }})
          </Button>
        </div>
        <div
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
            :class="[
              isOver(column.status) ? 'ring-2 ring-ring' : '',
              phoneColumn === column.status ? '' : 'max-md:hidden',
            ]"
          >
            <span
              aria-hidden="true"
              class="h-1 shrink-0 rounded-full"
              :class="COLOR_BAR[column.color]"
            />
            <h2
              :id="`coluna-${column.status}`"
              class="flex min-w-0 items-center justify-between gap-2 px-1 text-sm font-semibold max-md:sr-only"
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
                v-for="task in columns[column.status]"
                :key="task.id"
                :data-cartao="task.id"
                class="pb-2"
              >
                <DropMarker :active="dropsBefore(column.status, task.id)" />
                <TaskCard
                  :class="liftClass(task)"
                  :data-arrasto="dragStateOf(task)"
                  :task="task"
                  :prefs="cardPrefs"
                  :project="task.projectId ? projectNames.get(task.projectId) : undefined"
                  :due="dueLabel(task)"
                  :blockers="openBlockers(task).map((blocker) => blocker.title)"
                  :can-edit="canEdit"
                  :busy="work.isBusy || !work.ready"
                  :pending="isPending(task)"
                  @open="taskSheet?.open(task.id)"
                  @toggle="toggle(task)"
                >
                  <template #handle>
                    <button
                      v-if="canEdit"
                      type="button"
                      class="relative z-10 -ml-1.5 grid size-6 shrink-0 touch-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50 pointer-coarse:-my-1.5 pointer-coarse:size-9"
                      :disabled="!work.ready || work.isBusy"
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
                  </template>
                  <template #menu>
                    <ActionMenu
                      :label="`Mais ações de ${task.title}`"
                      :disabled="work.isBusy || !work.ready"
                      :items="cardMenu(task)"
                    />
                  </template>
                </TaskCard>
              </div>
            </TransitionGroup>
            <DropMarker :active="dropsBefore(column.status, null)" />
            <Button
              v-if="canEdit"
              variant="ghost"
              size="sm"
              class="justify-start text-muted-foreground"
              :aria-label="`Nova tarefa em ${columnTitle(column)}`"
              @click="createSheet?.open(column.status)"
            >
              <Plus class="size-4" aria-hidden="true" />
              Nova tarefa
            </Button>
          </section>
        </div>
      </template>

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
              :data-cartao="task.id"
              class="border-b border-border last:border-0"
            >
              <td class="py-2 pr-3">
                <button
                  type="button"
                  data-abrir
                  class="min-h-8 w-full min-w-48 rounded-md text-left font-medium break-words underline-offset-4 hover:underline pointer-coarse:min-h-11"
                  @click="taskSheet?.open(task.id)"
                >
                  {{ task.title }}
                </button>
              </td>
              <td class="py-2 pr-3">
                <label class="sr-only" :for="`tabela-coluna-${task.id}`"
                  >Coluna de "{{ task.title }}"</label
                >
                <select
                  :id="`tabela-coluna-${task.id}`"
                  :value="task.status"
                  :class="compactFieldClass"
                  :disabled="work.isBusy || !work.ready || !canEdit"
                  @change="move(task, ($event.target as HTMLSelectElement).value as TaskStatus)"
                >
                  <option v-for="option in TASK_STATUSES" :key="option" :value="option">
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
                  :disabled="work.isBusy || !work.ready || !canEdit"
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
                  :disabled="work.isBusy || !work.ready || !canEdit"
                  @change="setDue(task, ($event.target as HTMLInputElement).value)"
                />
              </td>
              <td class="py-2 pr-3 text-muted-foreground">
                {{ (task.projectId && projectNames.get(task.projectId)) || 'Nenhum' }}
              </td>
              <td class="py-2 pr-3">
                <div v-if="canEdit" class="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    :aria-label="`${task.status === 'done' ? 'Reabrir' : 'Concluir'} ${task.title}`"
                    :disabled="
                      work.isBusy ||
                      !work.ready ||
                      (task.status !== 'done' && openBlockers(task).length > 0)
                    "
                    @click="toggle(task)"
                  >
                    {{ task.status === 'done' ? 'Reabrir' : 'Concluir' }}
                  </Button>
                  <ActionMenu
                    :label="`Mais ações de ${task.title}`"
                    :disabled="work.isBusy || !work.ready"
                    :items="cardMenu(task)"
                  />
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
          class="flex items-center justify-between gap-3 py-3 text-sm"
        >
          <div class="min-w-0 flex-1 space-y-1">
            <button
              type="button"
              data-abrir
              class="w-full rounded-md text-left font-medium break-words underline-offset-4 hover:underline pointer-coarse:min-h-11"
              :class="task.status === 'done' ? 'text-muted-foreground line-through' : ''"
              @click="taskSheet?.open(task.id)"
            >
              {{ task.title }}
            </button>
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
          </div>
          <div v-if="canEdit" class="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              :aria-label="`${task.status === 'done' ? 'Reabrir' : 'Concluir'} ${task.title}`"
              :disabled="
                work.isBusy ||
                !work.ready ||
                (task.status !== 'done' && openBlockers(task).length > 0)
              "
              @click="toggle(task)"
            >
              {{ task.status === 'done' ? 'Reabrir' : 'Concluir' }}
            </Button>
            <ActionMenu
              :label="`Mais ações de ${task.title}`"
              :disabled="work.isBusy || !work.ready"
              :items="cardMenu(task)"
            />
          </div>
        </li>
      </ul>
      <div v-else :class="[sectionClass, emptyClass]">
        <p>Nenhuma tarefa nesta visão.</p>
        <Button v-if="canEdit" variant="outline" size="sm" @click="createSheet?.open()">
          <Plus class="size-4" aria-hidden="true" />
          Nova tarefa
        </Button>
      </div>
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

    <TaskCreateSheet ref="createSheet" @created="onCreated" />
    <TaskSheet ref="taskSheet" :can-edit="canEdit" :menu="sheetMenu" />
  </div>
</template>
