import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { z } from 'zod'
import {
  InboxCaptureSchema,
  InboxItemSchema,
  InboxVersionSchema,
  ProjectDraftSchema,
  ProjectSchema,
  ProjectTemplateDraftSchema,
  ProjectTemplateSchema,
  type ProjectTemplateDraft,
  type SavedProjectTemplate,
  TaskCardSchema,
  TaskDependenciesSchema,
  TaskDraftSchema,
  TaskSchema,
  ProjectVersionSchema,
  TaskVersionSchema,
  newInboxItem,
  searchKeyOf,
  type InboxCapture,
  type InboxItem,
  type InboxVersion,
  type Project,
  type Recurrence,
  type ProjectVersion,
  type TaskVersion,
  type ProjectDraft,
  type Task,
  type TaskCard,
  type TaskDraft,
  type TaskStatus,
} from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import {
  ExpectedError,
  createRecord,
  newRecordId,
  createRecordsBatch,
  fetchHistory,
  processInboxItemRecord,
  removeField,
  subscribeCollection,
  updateRecord,
  updateRecords,
  type RecordChange,
  type Subscription,
} from './work.repo'
import {
  ORDER_WRITES_MAX,
  blockersOf,
  createsCycle,
  groupByStatus,
  nextDueDate,
  placeInColumn,
  titleFromText,
  type CardPlace,
} from './work.logic'

/** Erro de validação do contrato: a mensagem já vem em PT-BR e pode ser exibida ao usuário. */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

/**
 * Campos do rascunho prontos para gravar. A chave de repetição só entra quando há repetição:
 * regras que ainda não a conhecem recusam `recurrence: null` em tarefas novas.
 */
function persistableDraft(
  draft: TaskDraft,
): Omit<TaskDraft, 'recurrence'> & { recurrence?: Recurrence } {
  const { recurrence, ...rest } = draft
  return recurrence ? { ...rest, recurrence } : rest
}

/** Registro completo de uma tarefa nova, com autoria e campos de controle. */
function newTaskRecord(
  workspaceId: string,
  id: string,
  draft: TaskDraft,
  uid: string,
  now: string,
) {
  return {
    ...persistableDraft(draft),
    id,
    workspaceId,
    state: 'active',
    createdBy: uid,
    updatedBy: uid,
    createdAt: now,
    updatedAt: now,
    version: 0,
    schemaVersion: 1,
    completedAt: draft.status === 'done' ? now : null,
    origin: 'manual',
    searchKey: searchKeyOf(draft.title, draft.description),
    deletedAt: null,
  }
}

/** Registro completo de um projeto novo. */
function newProjectRecord(
  workspaceId: string,
  id: string,
  draft: ProjectDraft,
  uid: string,
  now: string,
) {
  return {
    ...draft,
    id,
    workspaceId,
    state: 'active',
    createdBy: uid,
    updatedBy: uid,
    createdAt: now,
    updatedAt: now,
    version: 0,
    schemaVersion: 1,
    searchKey: searchKeyOf(draft.title, draft.description),
    deletedAt: null,
  }
}

/**
 * Dados de trabalho (tarefas, projetos, caixa de entrada) do espaço ativo, em tempo real.
 * Cada escrita passa pelo contrato antes de ir ao Firestore; as regras validam de novo.
 */
export const useWorkStore = defineStore('work', () => {
  const tasks = ref<Task[]>([])
  const projects = ref<Project[]>([])
  const inboxItems = ref<InboxItem[]>([])
  const templates = ref<SavedProjectTemplate[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const invalidCount = ref(0)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  const workspaceId = ref<string | null>(null)
  /** Verdadeiro quando há espaço ativo e os dados iniciais já chegaram: só então as escritas fazem sentido. */
  const ready = computed(() => workspaceId.value !== null && !loading.value)

  let subscriptions: Subscription[] = []
  let loaded = { tasks: false, projects: false, inbox: false, templates: false }

  /** Passa a ouvir o espaço informado. Chamar de novo com o mesmo espaço não faz nada. */
  function start(id: string): void {
    if (id === workspaceId.value) return
    stop()
    workspaceId.value = id
    loading.value = true
    loaded = { tasks: false, projects: false, inbox: false, templates: false }
    const fail = (message: string) => {
      error.value = message
      loading.value = false
    }
    const settle = (name: keyof typeof loaded) => {
      loaded[name] = true
      if (loaded.tasks && loaded.projects && loaded.inbox && loaded.templates) loading.value = false
    }
    subscriptions = [
      subscribeCollection(id, 'tasks', TaskSchema, {
        onData(items, invalid) {
          tasks.value = items
          invalidCount.value += invalid
          error.value = null
          settle('tasks')
        },
        onError: fail,
      }),
      subscribeCollection(id, 'projects', ProjectSchema, {
        onData(items, invalid) {
          projects.value = items
          invalidCount.value += invalid
          settle('projects')
        },
        onError: fail,
      }),
      subscribeCollection(id, 'inboxItems', InboxItemSchema, {
        onData(items, invalid) {
          inboxItems.value = items
          invalidCount.value += invalid
          settle('inbox')
        },
        onError: fail,
      }),
      subscribeCollection(id, 'projectTemplates', ProjectTemplateSchema, {
        onData(items, invalid) {
          templates.value = items
          invalidCount.value += invalid
          settle('templates')
        },
        onError: fail,
      }),
    ]
  }

  function stop(): void {
    for (const unsubscribe of subscriptions) unsubscribe()
    subscriptions = []
    workspaceId.value = null
    tasks.value = []
    projects.value = []
    inboxItems.value = []
    templates.value = []
    loading.value = false
    error.value = null
    invalidCount.value = 0
  }

  function currentUid(): string {
    const uid = useAuthStore().user?.uid
    if (!uid) throw new Error('Entre na sua conta para continuar.')
    return uid
  }

  function currentWorkspace(): string {
    if (!workspaceId.value) throw new Error('Nenhum espaço selecionado.')
    return workspaceId.value
  }

  async function run(action: () => Promise<void>, fallback: string): Promise<boolean> {
    isBusy.value = true
    actionError.value = null
    try {
      await action()
      return true
    } catch (cause) {
      const keepMessage = cause instanceof ValidationError || cause instanceof ExpectedError
      actionError.value = keepMessage ? cause.message : fallback
      return false
    } finally {
      isBusy.value = false
    }
  }

  /** Converte a validação do contrato em erro com a primeira mensagem em PT-BR. */
  function parseOrThrow<T>(result: z.ZodSafeParseResult<T>): T {
    if (!result.success)
      throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos.')
    return result.data
  }

  // ---------- Tarefas ----------

  async function createTask(input: z.input<typeof TaskDraftSchema>): Promise<boolean> {
    return run(async () => {
      const draft = parseOrThrow(TaskDraftSchema.safeParse(input))
      const uid = currentUid()
      const now = new Date().toISOString()
      const id = newRecordId()
      const workspaceId = currentWorkspace()
      await createRecord(workspaceId, 'tasks', id, newTaskRecord(workspaceId, id, draft, uid, now))
    }, 'Não foi possível criar a tarefa agora.')
  }

  /** Valida a mudança e monta o que gravar. Recalcula busca, conclusão e repetição quando preciso. */
  function taskPatch(
    task: Task,
    changes: Partial<TaskDraft>,
    now: string,
  ): Record<string, unknown> {
    const merged = parseOrThrow(
      TaskDraftSchema.safeParse({
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        projectId: task.projectId,
        dueDate: task.dueDate,
        estimateMinutes: task.estimateMinutes,
        recurrence: task.recurrence,
        ...changes,
      }),
    )
    if (merged.status === 'done' && task.status !== 'done') {
      const open = blockersOf(task, tasks.value)
      if (open.length > 0) {
        const titles = open.map((blocker) => `"${blocker.title}"`).join(', ')
        throw new ValidationError(`Conclua antes: ${titles}.`)
      }
    }
    const patch: Record<string, unknown> = {
      ...merged,
      searchKey: searchKeyOf(merged.title, merged.description),
      recurrence: merged.recurrence ?? removeField(),
    }
    if (changes.status !== undefined) {
      patch.completedAt = merged.status === 'done' ? (task.completedAt ?? now) : null
    }
    // Tarefa repetida que é concluída volta a "A fazer" com o próximo prazo, em vez de ficar concluída.
    if (merged.status === 'done' && task.status !== 'done' && merged.recurrence && merged.dueDate) {
      patch.status = 'todo'
      patch.dueDate = nextDueDate(merged.dueDate, merged.recurrence)
      patch.completedAt = null
      // A próxima ocorrência começa do zero.
      if (task.checklist.length > 0)
        patch.checklist = task.checklist.map((step) => ({ ...step, done: false }))
      if (task.progress !== null) patch.progress = removeField()
    }
    // A posição vale para uma coluna: em outra, o cartão volta à ordem automática.
    if (patch.status !== task.status) patch.order = removeField()
    return patch
  }

  /** Atualiza campos de uma tarefa com controle de versão. */
  async function updateTask(task: Task, changes: Partial<TaskDraft>): Promise<boolean> {
    return run(async () => {
      const now = new Date().toISOString()
      const patch = taskPatch(task, changes, now)
      await updateRecord(
        currentWorkspace(),
        'tasks',
        task.id,
        task.version,
        patch,
        currentUid(),
        now,
      )
    }, 'Não foi possível salvar a tarefa agora.')
  }

  /** Define ou remove a repetição. Repetir exige prazo: a validação do contrato informa o erro. */
  /** Versões anteriores da tarefa, mais recente primeiro. Entradas que não passam no contrato são ignoradas. */
  async function loadTaskHistory(task: Task): Promise<TaskVersion[] | null> {
    try {
      const raw = await fetchHistory(currentWorkspace(), 'tasks', task.id)
      return raw.flatMap((item) => {
        const parsed = TaskVersionSchema.safeParse(item)
        return parsed.success ? [parsed.data] : []
      })
    } catch {
      return null
    }
  }

  /** Reaplica o conteúdo de uma versão anterior como uma nova alteração (com versão e validação). */
  function restoreTaskVersion(task: Task, version: TaskVersion): Promise<boolean> {
    return updateTask(task, {
      title: version.title,
      description: version.description,
      status: version.status,
      priority: version.priority,
      projectId: version.projectId,
      dueDate: version.dueDate,
      estimateMinutes: version.estimateMinutes,
    })
  }

  function setRecurrence(task: Task, recurrence: Recurrence | null): Promise<boolean> {
    return updateTask(task, { recurrence })
  }

  function moveTask(task: Task, status: TaskStatus): Promise<boolean> {
    return updateTask(task, { status })
  }

  /**
   * Põe o cartão num lugar da coluna, a mesma ou outra (ADR-094). Grava as posições necessárias numa
   * transação: se falhar, nada muda.
   */
  function placeTask(task: Task, status: TaskStatus, place: CardPlace): Promise<boolean> {
    return run(async () => {
      const now = new Date().toISOString()
      const moved = status !== task.status
      const own: Record<string, unknown> = moved ? taskPatch(task, { status }, now) : {}
      const records: RecordChange[] = [
        { id: task.id, expectedVersion: task.version, changes: own, history: moved },
      ]
      // Tarefa repetida concluída volta a "A fazer": a posição pedida em "Concluído" não se aplica.
      if (!moved || own.status === status) {
        const plan = placeInColumn(groupByStatus(tasks.value)[status], task.id, place)
        if (plan.length <= ORDER_WRITES_MAX) {
          const byId = new Map(tasks.value.map((item) => [item.id, item]))
          for (const { id, order } of plan) {
            const other = byId.get(id)
            if (id === task.id) own.order = order
            else if (other)
              records.push({
                id,
                expectedVersion: other.version,
                changes: { order },
                history: false,
              })
          }
        } else if (!moved)
          throw new ValidationError(
            'Há cartões demais acima desse lugar. Solte o cartão mais perto do topo.',
          )
      }
      await updateRecords(currentWorkspace(), 'tasks', records, currentUid(), now)
    }, 'Não foi possível mover a tarefa agora.')
  }

  /** Desfaz a troca de coluna: devolve a coluna e a posição que o cartão tinha. */
  function undoColumnMove(task: Task, status: TaskStatus, order: number | null): Promise<boolean> {
    return run(async () => {
      const now = new Date().toISOString()
      await updateRecord(
        currentWorkspace(),
        'tasks',
        task.id,
        task.version,
        { ...taskPatch(task, { status }, now), order: order ?? removeField() },
        currentUid(),
        now,
      )
    }, 'Não foi possível desfazer o movimento agora.')
  }

  function toggleDone(task: Task): Promise<boolean> {
    return moveTask(task, task.status === 'done' ? 'todo' : 'done')
  }

  /**
   * Desfaz a conclusão. Na tarefa repetida, devolve também o prazo, as etapas e o progresso, que a
   * conclusão tinha avançado para a próxima ocorrência.
   */
  function undoCompletion(latest: Task, before: Task): Promise<boolean> {
    return run(async () => {
      const now = new Date().toISOString()
      const patch = taskPatch(latest, { status: before.status, dueDate: before.dueDate }, now)
      await updateRecord(
        currentWorkspace(),
        'tasks',
        latest.id,
        latest.version,
        {
          ...patch,
          order: before.order ?? removeField(),
          ...(before.recurrence && {
            checklist: before.checklist,
            progress: before.progress ?? removeField(),
          }),
        },
        currentUid(),
        now,
      )
    }, 'Não foi possível reabrir a tarefa agora.')
  }

  function setTaskState(task: Task, state: 'active' | 'deleted'): Promise<boolean> {
    return run(async () => {
      const now = new Date().toISOString()
      await updateRecord(
        currentWorkspace(),
        'tasks',
        task.id,
        task.version,
        { state, deletedAt: state === 'deleted' ? now : null },
        currentUid(),
        now,
      )
    }, 'Não foi possível atualizar a tarefa agora.')
  }

  const trashTask = (task: Task) => setTaskState(task, 'deleted')
  const restoreTask = (task: Task) => setTaskState(task, 'active')

  /**
   * Define quais tarefas bloqueiam esta. Só aceita tarefas ativas do espaço e recusa ciclos.
   * A checagem de ciclo usa a lista carregada; as regras não percorrem o grafo, então é uma garantia do cliente.
   */
  function setDependencies(task: Task, blockedBy: string[]): Promise<boolean> {
    return run(async () => {
      const ids = parseOrThrow(TaskDependenciesSchema.safeParse([...new Set(blockedBy)]))
      const active = new Set(tasks.value.filter((item) => item.state === 'active').map((i) => i.id))
      if (ids.some((id) => !active.has(id)))
        throw new ValidationError('Escolha só tarefas ativas do seu espaço.')
      if (createsCycle(task.id, ids, tasks.value))
        throw new ValidationError('Essa dependência criaria um ciclo entre tarefas.')
      const now = new Date().toISOString()
      await updateRecord(
        currentWorkspace(),
        'tasks',
        task.id,
        task.version,
        { blockedBy: ids },
        currentUid(),
        now,
      )
    }, 'Não foi possível salvar as dependências agora.')
  }

  /**
   * Capa, etiquetas, checklist e porcentagem (ADR-093). Campo vazio sai do documento, para que
   * tarefas que não usam esses campos continuem aceitas por regras que ainda não os conhecem.
   */
  function setCard(task: Task, changes: Partial<TaskCard>): Promise<boolean> {
    return run(async () => {
      const parsed = parseOrThrow(TaskCardSchema.partial().safeParse(changes))
      const patch = Object.fromEntries(
        (Object.keys(changes) as (keyof TaskCard)[]).map((key) => {
          const value = parsed[key] ?? null
          const empty = value === null || (Array.isArray(value) && value.length === 0)
          return [key, empty ? removeField() : value]
        }),
      )
      await updateRecord(
        currentWorkspace(),
        'tasks',
        task.id,
        task.version,
        patch,
        currentUid(),
        new Date().toISOString(),
      )
    }, 'Não foi possível salvar o cartão agora.')
  }

  // ---------- Projetos ----------

  async function createProject(input: ProjectDraft): Promise<boolean> {
    return run(async () => {
      const draft = parseOrThrow(ProjectDraftSchema.safeParse(input))
      const uid = currentUid()
      const now = new Date().toISOString()
      const id = newRecordId()
      const workspaceId = currentWorkspace()
      await createRecord(
        workspaceId,
        'projects',
        id,
        newProjectRecord(workspaceId, id, draft, uid, now),
      )
    }, 'Não foi possível criar o projeto agora.')
  }

  /**
   * Cria um projeto a partir de um modelo, com as tarefas listadas em "A fazer".
   * Tudo é validado antes de gravar. O projeto vai primeiro, porque as regras exigem que ele exista
   * para aceitar as tarefas; se o lote de tarefas falhar, o projeto permanece e a mensagem avisa.
   */
  async function createProjectFromTemplate(
    template: Pick<SavedProjectTemplate, 'name' | 'description' | 'tasks'>,
    name: string,
  ): Promise<boolean> {
    isBusy.value = true
    actionError.value = null
    try {
      const projectDraft = parseOrThrow(
        ProjectDraftSchema.safeParse({
          title: name.trim() || template.name,
          description: template.description,
        }),
      )
      const uid = currentUid()
      const workspaceId = currentWorkspace()
      const now = new Date().toISOString()
      const projectId = newRecordId()
      const taskDrafts = template.tasks.map((title) =>
        parseOrThrow(TaskDraftSchema.safeParse({ title, projectId })),
      )
      await createRecord(
        workspaceId,
        'projects',
        projectId,
        newProjectRecord(workspaceId, projectId, projectDraft, uid, now),
      )
      try {
        await createRecordsBatch(
          workspaceId,
          'tasks',
          taskDrafts.map((draft) => {
            const id = newRecordId()
            return { id, data: newTaskRecord(workspaceId, id, draft, uid, now) }
          }),
        )
      } catch {
        actionError.value =
          'O projeto foi criado, mas as tarefas do modelo não. Crie-as manualmente.'
        return false
      }
      return true
    } catch (cause) {
      actionError.value =
        cause instanceof ValidationError ? cause.message : 'Não foi possível criar o projeto agora.'
      return false
    } finally {
      isBusy.value = false
    }
  }

  // ---------- Modelos de projeto do usuário ----------

  async function createTemplate(input: ProjectTemplateDraft): Promise<boolean> {
    return run(async () => {
      const draft = parseOrThrow(ProjectTemplateDraftSchema.safeParse(input))
      const uid = currentUid()
      const now = new Date().toISOString()
      const id = newRecordId()
      const workspaceId = currentWorkspace()
      await createRecord(workspaceId, 'projectTemplates', id, {
        ...draft,
        description: draft.description ?? '',
        id,
        workspaceId,
        state: 'active',
        createdBy: uid,
        updatedBy: uid,
        createdAt: now,
        updatedAt: now,
        version: 0,
        schemaVersion: 1,
        searchKey: searchKeyOf(draft.name, draft.description),
        deletedAt: null,
      })
    }, 'Não foi possível salvar o modelo agora.')
  }

  async function updateTemplate(
    template: SavedProjectTemplate,
    input: ProjectTemplateDraft,
  ): Promise<boolean> {
    return run(async () => {
      const draft = parseOrThrow(ProjectTemplateDraftSchema.safeParse(input))
      const now = new Date().toISOString()
      await updateRecord(
        currentWorkspace(),
        'projectTemplates',
        template.id,
        template.version,
        {
          name: draft.name,
          description: draft.description ?? '',
          tasks: draft.tasks,
          searchKey: searchKeyOf(draft.name, draft.description),
        },
        currentUid(),
        now,
      )
    }, 'Não foi possível salvar o modelo agora.')
  }

  async function setTemplateState(
    template: SavedProjectTemplate,
    state: 'active' | 'deleted',
  ): Promise<boolean> {
    return run(async () => {
      const now = new Date().toISOString()
      await updateRecord(
        currentWorkspace(),
        'projectTemplates',
        template.id,
        template.version,
        { state, deletedAt: state === 'deleted' ? now : null },
        currentUid(),
        now,
      )
    }, 'Não foi possível atualizar o modelo agora.')
  }

  /** Versões anteriores de um projeto, mais recente primeiro. null se a leitura falhar. */
  async function loadProjectHistory(project: Project): Promise<ProjectVersion[] | null> {
    try {
      const raw = await fetchHistory(currentWorkspace(), 'projects', project.id)
      return raw.flatMap((item) => {
        const parsed = ProjectVersionSchema.safeParse(item)
        return parsed.success ? [parsed.data] : []
      })
    } catch {
      return null
    }
  }

  /** Reaplica o conteúdo de uma versão de projeto como nova alteração. */
  function restoreProjectVersion(project: Project, version: ProjectVersion): Promise<boolean> {
    return updateProject(project, {
      title: version.title,
      description: version.description,
      status: version.status,
      priority: version.priority,
      startDate: version.startDate,
      dueDate: version.dueDate,
    })
  }

  async function updateProject(project: Project, changes: Partial<ProjectDraft>): Promise<boolean> {
    return run(async () => {
      const merged = parseOrThrow(
        ProjectDraftSchema.safeParse({
          title: project.title,
          description: project.description,
          status: project.status,
          priority: project.priority,
          startDate: project.startDate,
          dueDate: project.dueDate,
          ...changes,
        }),
      )
      const now = new Date().toISOString()
      await updateRecord(
        currentWorkspace(),
        'projects',
        project.id,
        project.version,
        { ...merged, searchKey: searchKeyOf(merged.title, merged.description) },
        currentUid(),
        now,
      )
    }, 'Não foi possível salvar o projeto agora.')
  }

  async function setProjectState(project: Project, state: 'active' | 'deleted'): Promise<boolean> {
    return run(async () => {
      const now = new Date().toISOString()
      await updateRecord(
        currentWorkspace(),
        'projects',
        project.id,
        project.version,
        { state, deletedAt: state === 'deleted' ? now : null },
        currentUid(),
        now,
      )
    }, 'Não foi possível atualizar o projeto agora.')
  }

  // ---------- Caixa de entrada ----------

  async function captureInbox(input: InboxCapture): Promise<boolean> {
    return run(async () => {
      const capture = parseOrThrow(InboxCaptureSchema.safeParse(input))
      const id = newRecordId()
      await createRecord(currentWorkspace(), 'inboxItems', id, {
        ...newInboxItem(capture, {
          id,
          workspaceId: currentWorkspace(),
          uid: currentUid(),
          now: new Date().toISOString(),
        }),
      })
    }, 'Não foi possível capturar agora.')
  }

  /** Cria uma tarefa a partir do item (título = primeira linha) e arquiva o item, de forma atômica. */
  async function processInbox(item: InboxItem, project: string | null = null): Promise<boolean> {
    return run(async () => {
      const uid = currentUid()
      const now = new Date().toISOString()
      const taskId = newRecordId()
      const draft = parseOrThrow(
        TaskDraftSchema.safeParse({
          title: titleFromText(item.text),
          description: item.url ? `${item.text}\n\n${item.url}`.slice(0, 5000) : item.text,
          projectId: project,
        }),
      )
      await processInboxItemRecord(
        currentWorkspace(),
        item.id,
        item.version,
        taskId,
        {
          ...persistableDraft(draft),
          id: taskId,
          workspaceId: currentWorkspace(),
          state: 'active',
          createdBy: uid,
          updatedBy: uid,
          createdAt: now,
          updatedAt: now,
          version: 0,
          schemaVersion: 1,
          completedAt: null,
          origin: 'inbox',
          searchKey: searchKeyOf(draft.title, draft.description),
          deletedAt: null,
        },
        uid,
        now,
      )
    }, 'Não foi possível transformar o item em tarefa.')
  }

  /** Estados anteriores de um item, mais recente primeiro. null se a leitura falhar. */
  async function loadInboxHistory(item: InboxItem): Promise<InboxVersion[] | null> {
    try {
      const raw = await fetchHistory(currentWorkspace(), 'inboxItems', item.id)
      const versions = raw.flatMap((entry) => {
        const parsed = InboxVersionSchema.safeParse(entry)
        return parsed.success ? [parsed.data] : []
      })
      // Até a LIFE-50, virar tarefa não guardava a versão anterior. A captura ainda está no item.
      if (item.version === 1 && !versions.length)
        versions.push({
          version: 0,
          text: item.text,
          url: item.url,
          kind: item.kind,
          processedTaskId: null,
          state: 'active',
          deletedAt: null,
          updatedBy: item.createdBy,
          updatedAt: item.createdAt,
        })
      return versions
    } catch {
      return null
    }
  }

  function setInboxState(
    item: InboxItem,
    state: 'active' | 'archived' | 'deleted',
  ): Promise<boolean> {
    return run(async () => {
      const now = new Date().toISOString()
      await updateRecord(
        currentWorkspace(),
        'inboxItems',
        item.id,
        item.version,
        { state, deletedAt: state === 'deleted' ? now : null },
        currentUid(),
        now,
      )
    }, 'Não foi possível atualizar o item agora.')
  }

  return {
    workspaceId,
    ready,
    tasks,
    projects,
    inboxItems,
    templates,
    loading,
    error,
    invalidCount,
    actionError,
    isBusy,
    start,
    stop,
    createTask,
    updateTask,
    setRecurrence,
    loadTaskHistory,
    restoreTaskVersion,
    moveTask,
    placeTask,
    undoColumnMove,
    toggleDone,
    undoCompletion,
    trashTask,
    restoreTask,
    setDependencies,
    setCard,
    createProject,
    createProjectFromTemplate,
    createTemplate,
    updateTemplate,
    setTemplateState,
    updateProject,
    setProjectState,
    captureInbox,
    processInbox,
    setInboxState,
    loadInboxHistory,
    loadProjectHistory,
    restoreProjectVersion,
  }
})
