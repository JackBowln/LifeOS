import {
  PRIORITIES,
  TASK_STATUSES,
  TASK_VIEWS,
  isTaskDone,
  type Recurrence,
  searchKeyOf,
  type Priority,
  type Project,
  type ProjectStatus,
  type Task,
  type TaskStatus,
  type TaskViewId,
} from '@lifeos/contracts'

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'A fazer',
  planned: 'Planejado',
  doing: 'Em andamento',
  waiting: 'Aguardando',
  done: 'Concluído',
}

export const PRIORITY_LABEL: Record<Priority, string> = {
  none: 'Sem prioridade',
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
}

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  planned: 'Planejado',
  active: 'Em andamento',
  paused: 'Pausado',
  done: 'Concluído',
}

const PRIORITY_RANK: Record<Priority, number> = { high: 3, medium: 2, low: 1, none: 0 }

/** Data civil de hoje no fuso informado (ex.: Europe/Lisbon), no formato AAAA-MM-DD. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export type DueState = 'done' | 'overdue' | 'today' | 'upcoming' | 'none'

/** Situação do prazo em relação a hoje. Tarefas concluídas não ficam atrasadas. */
export function dueStateOf(task: Pick<Task, 'status' | 'dueDate'>, today: string): DueState {
  if (task.status === 'done') return 'done'
  if (!task.dueDate) return 'none'
  if (task.dueDate < today) return 'overdue'
  if (task.dueDate === today) return 'today'
  return 'upcoming'
}

/** Ordem do Kanban: prioridade mais alta primeiro, depois prazo mais próximo, depois título. */
export function compareTasks(a: Task, b: Task): number {
  const priority = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority]
  if (priority !== 0) return priority
  const due = (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31')
  if (due !== 0) return due
  return a.title.localeCompare(b.title, 'pt-BR')
}

/** Ordem na coluna: primeiro as posições manuais, depois a ordem automática (ADR-094). */
function compareInColumn(a: Task, b: Task): number {
  if (a.order !== null && b.order !== null) return a.order - b.order || compareTasks(a, b)
  if (a.order !== null) return -1
  if (b.order !== null) return 1
  return compareTasks(a, b)
}

const ORDER_GAP = 1024
/** Posições gravadas de uma vez. Acima disso, a coluna automática é longa demais para fixar. */
export const ORDER_WRITES_MAX = 100

/** Lugar de um cartão pelos vizinhos que a pessoa vê. Filtros podem esconder os que estão no meio. */
export interface CardPlace {
  beforeId: string | null
  afterId: string | null
}

/**
 * Posições a gravar para pôr o cartão no lugar pedido. Em geral, só a dele. Os cartões acima que
 * ainda seguem a ordem automática também ganham posição, para continuarem acima.
 */
export function placeInColumn(
  column: Task[],
  taskId: string,
  place: CardPlace,
): { id: string; order: number }[] {
  const others = column.filter((task) => task.id !== taskId)
  const before = others.findIndex((task) => task.id === place.beforeId)
  const after = others.findIndex((task) => task.id === place.afterId)
  const index = before >= 0 ? before : after >= 0 ? after + 1 : others.length

  const writes: { id: string; order: number }[] = []
  let previous: number | null = null
  for (const task of others.slice(0, index)) {
    if (task.order === null) {
      previous = (previous ?? 0) + ORDER_GAP
      writes.push({ id: task.id, order: previous })
    } else previous = task.order
  }
  const next = others[index]?.order ?? null
  if (previous === null) return [{ id: taskId, order: next === null ? 0 : next - ORDER_GAP }]
  if (next === null) return [...writes, { id: taskId, order: previous + ORDER_GAP }]
  const middle = (previous + next) / 2
  if (middle > previous && middle < next) return [{ id: taskId, order: middle }]

  // Sem espaço entre os vizinhos: numera de novo só os cartões que já têm posição.
  const manual = others.filter((task) => task.order !== null).map((task) => task.id)
  manual.splice(index, 0, taskId)
  return manual.map((id, position) => ({ id, order: position * ORDER_GAP }))
}

/** Agrupa tarefas ativas por coluna do Kanban, já ordenadas. */
export function groupByStatus(tasks: Task[]): Record<TaskStatus, Task[]> {
  const groups = Object.fromEntries(
    TASK_STATUSES.map((status) => [status, [] as Task[]]),
  ) as Record<TaskStatus, Task[]>
  for (const task of tasks) {
    if (task.state !== 'active') continue
    groups[task.status].push(task)
  }
  for (const status of TASK_STATUSES) groups[status].sort(compareInColumn)
  return groups
}

export interface TaskFilter {
  query?: string
  priority?: Priority | 'all'
  projectId?: string | 'all'
}

/** Busca textual sobre a chave normalizada (sem acentos e sem diferença de maiúsculas). */
export function filterTasks(tasks: Task[], filter: TaskFilter): Task[] {
  const terms = searchKeyOf(filter.query ?? '')
    .split(' ')
    .filter(Boolean)
  return tasks.filter((task) => {
    if (filter.priority && filter.priority !== 'all' && task.priority !== filter.priority)
      return false
    if (filter.projectId && filter.projectId !== 'all' && task.projectId !== filter.projectId)
      return false
    return terms.every((term) => task.searchKey.includes(term))
  })
}

/** Progresso do cartão: pela checklist quando existe, senão pela porcentagem. Sem nenhum, null. */
export function taskProgress(
  task: Pick<Task, 'checklist' | 'progress'>,
): { percent: number; text: string } | null {
  const total = task.checklist.length
  if (total > 0) {
    const done = task.checklist.filter((step) => step.done).length
    return { percent: Math.round((done / total) * 100), text: `${done} de ${total}` }
  }
  return task.progress === null ? null : { percent: task.progress, text: `${task.progress}%` }
}

export interface ProjectProgress {
  done: number
  total: number
  /** Percentual de tarefas concluídas. null quando não há tarefas (sem número inventado). */
  percent: number | null
}

/** Definição: progresso = tarefas concluídas / tarefas ativas do projeto. */
export function projectProgress(projectId: string, tasks: Task[]): ProjectProgress {
  const linked = tasks.filter((task) => task.state === 'active' && task.projectId === projectId)
  const done = linked.filter((task) => task.status === 'done').length
  const total = linked.length
  return { done, total, percent: total === 0 ? null : Math.round((done / total) * 100) }
}

export interface TodaySummary {
  overdue: number
  dueToday: number
  inboxPending: number
  projectsActive: number
}

export function todaySummary(
  tasks: Task[],
  inboxPending: number,
  projects: Project[],
  today: string,
): TodaySummary {
  const active = tasks.filter((task) => task.state === 'active')
  return {
    overdue: active.filter((task) => dueStateOf(task, today) === 'overdue').length,
    dueToday: active.filter((task) => dueStateOf(task, today) === 'today').length,
    inboxPending,
    projectsActive: projects.filter(
      (project) => project.state === 'active' && project.status === 'active',
    ).length,
  }
}

export function isPriority(value: string): value is Priority {
  return (PRIORITIES as readonly string[]).includes(value)
}

/** Título sugerido ao transformar uma captura em tarefa: primeira linha, até 200 caracteres. */
export function titleFromText(text: string): string {
  const firstLine = text.split('\n').find((line) => line.trim().length > 0) ?? ''
  return firstLine.trim().slice(0, 200) || 'Tarefa sem título'
}

/**
 * Bloqueadores abertos de uma tarefa: dependências ativas que ainda não foram concluídas.
 * Dependências na lixeira ou inexistentes não bloqueiam.
 */
export function blockersOf(task: Pick<Task, 'blockedBy'>, tasks: Task[]): Task[] {
  const byId = new Map(tasks.map((item) => [item.id, item]))
  const blockers: Task[] = []
  for (const id of task.blockedBy) {
    const blocker = byId.get(id)
    if (blocker && blocker.state === 'active' && !isTaskDone(blocker)) blockers.push(blocker)
  }
  return blockers
}

/**
 * Verdadeiro se usar `blockedBy` em `taskId` fecharia um ciclo de dependências (inclusive auto-referência).
 * Percorre as dependências já gravadas, incluindo tarefas na lixeira, para não deixar ciclos voltarem ao restaurar.
 */
export function createsCycle(taskId: string, blockedBy: string[], tasks: Task[]): boolean {
  if (blockedBy.includes(taskId)) return true
  const byId = new Map(tasks.map((item) => [item.id, item]))
  const seen = new Set<string>()
  const pending = [...blockedBy]
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    if (id === taskId) return true
    if (seen.has(id)) continue
    seen.add(id)
    const next = byId.get(id)
    if (next) pending.push(...next.blockedBy)
  }
  return false
}

/**
 * Próxima data de uma tarefa repetida: um passo (dias, semanas ou meses) a partir do prazo atual.
 * Em meses, o dia é limitado ao último dia do mês de destino (31/jan + 1 mês = 28 ou 29/fev).
 */
export function nextDueDate(dueDate: string, recurrence: Recurrence): string {
  const [year, month, day] = dueDate.split('-').map(Number)
  if (year === undefined || month === undefined || day === undefined) return dueDate
  if (recurrence.unit === 'month') {
    const targetIndex = month - 1 + recurrence.interval
    const lastDay = new Date(Date.UTC(year, targetIndex + 1, 0)).getUTCDate()
    return new Date(Date.UTC(year, targetIndex, Math.min(day, lastDay))).toISOString().slice(0, 10)
  }
  const days = recurrence.unit === 'week' ? 7 * recurrence.interval : recurrence.interval
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

/** Texto curto da repetição, para cartões e formulários. */
export function describeRecurrence(recurrence: Recurrence): string {
  const { unit, interval } = recurrence
  if (interval === 1) return { day: 'Todo dia', week: 'Toda semana', month: 'Todo mês' }[unit]
  return {
    day: `A cada ${interval} dias`,
    week: `A cada ${interval} semanas`,
    month: `A cada ${interval} meses`,
  }[unit]
}

/** Visões de tarefas além do Kanban. Todas são recortes dos mesmos dados (sem nova coleção). */
export { TASK_VIEWS }
export type TaskView = TaskViewId

export const TASK_VIEW_LABEL: Record<TaskView, string> = {
  board: 'Kanban',
  list: 'Lista',
  table: 'Tabela',
  upcoming: 'Próximas (7 dias)',
  overdue: 'Atrasadas',
  waiting: 'Aguardando',
  backlog: 'Backlog (sem prazo)',
}

/** Janela da visão "Próximas": hoje e os 7 dias seguintes. */
export const UPCOMING_WINDOW_DAYS = 7

/** Soma dias a uma data civil AAAA-MM-DD. */
export function addDaysTo(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number)
  if (year === undefined || month === undefined || day === undefined) return date
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

/** Ordem das visões de lista: prazo mais próximo primeiro (sem prazo por último), depois prioridade. */
function byDueThenRank(a: Task, b: Task): number {
  const due = (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31')
  return due !== 0 ? due : compareTasks(a, b)
}

/**
 * Tarefas de uma visão de lista. A visão "board" não passa por aqui (usa groupByStatus).
 * Tarefas concluídas ficam de fora das visões de prazo e de backlog.
 */
export function tasksForView(
  view: Exclude<TaskView, 'board'>,
  tasks: Task[],
  today: string,
): Task[] {
  const active = tasks.filter((task) => task.state === 'active')
  const open = active.filter((task) => task.status !== 'done')
  const end = addDaysTo(today, UPCOMING_WINDOW_DAYS)
  let selected: Task[]
  switch (view) {
    case 'list':
    case 'table':
      selected = active
      break
    case 'upcoming':
      selected = open.filter(
        (task) => task.dueDate !== null && task.dueDate >= today && task.dueDate <= end,
      )
      break
    case 'overdue':
      selected = open.filter((task) => dueStateOf(task, today) === 'overdue')
      break
    case 'waiting':
      selected = open.filter((task) => task.status === 'waiting')
      break
    case 'backlog':
      selected = open.filter((task) => task.dueDate === null)
      break
  }
  return [...selected].sort(byDueThenRank)
}

/** Linha do tempo de projetos: posições em porcentagem sobre um intervalo de datas civis. */
export interface TimelineRange {
  start: string
  end: string
}

export interface TimelineBar {
  /** Posição inicial, em % do intervalo. */
  left: number
  /** Largura, em % do intervalo. Projetos com uma data só aparecem como marcador estreito. */
  width: number
}

function dayNumberOf(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  return Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1) / 86_400_000
}

/** Intervalo que cobre todos os projetos com data e também hoje. Sem datas, usa hoje ± 7 dias. */
export function timelineRangeOf(
  projects: Pick<Project, 'startDate' | 'dueDate'>[],
  today: string,
): TimelineRange {
  const dates = [today, ...projects.flatMap((project) => [project.startDate, project.dueDate])]
  const known = dates.filter((date): date is string => typeof date === 'string')
  let start = known.reduce((a, b) => (a < b ? a : b))
  let end = known.reduce((a, b) => (a > b ? a : b))
  if (start === end) {
    start = addDaysTo(start, -7)
    end = addDaysTo(end, 7)
  }
  return { start, end }
}

/** Posição de uma data dentro do intervalo, limitada entre 0% e 100%. */
export function timelinePositionOf(date: string, range: TimelineRange): number {
  const total = dayNumberOf(range.end) - dayNumberOf(range.start)
  const offset = dayNumberOf(date) - dayNumberOf(range.start)
  return Math.min(100, Math.max(0, (offset / total) * 100))
}

/** Barra do projeto no intervalo. Null quando o projeto não tem nenhuma data. */
export function timelineBarOf(
  project: Pick<Project, 'startDate' | 'dueDate'>,
  range: TimelineRange,
): TimelineBar | null {
  const first = project.startDate ?? project.dueDate
  const last = project.dueDate ?? project.startDate
  if (!first || !last) return null
  const from = first <= last ? first : last
  const to = first <= last ? last : first
  const left = timelinePositionOf(from, range)
  const right = timelinePositionOf(to, range)
  return { left, width: Math.max(right - left, 1.5) }
}
