import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { z } from 'zod'
import {
  InboxCaptureSchema,
  InboxItemSchema,
  ProjectDraftSchema,
  ProjectSchema,
  TaskDraftSchema,
  TaskSchema,
  searchKeyOf,
  type InboxCapture,
  type InboxItem,
  type Project,
  type ProjectDraft,
  type Task,
  type TaskDraft,
  type TaskStatus,
} from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import {
  ConflictError,
  createRecord,
  newRecordId,
  processInboxItemRecord,
  subscribeCollection,
  updateRecord,
  type Subscription,
} from './work.repo'
import { titleFromText } from './work.logic'

/** Erro de validação do contrato: a mensagem já vem em PT-BR e pode ser exibida ao usuário. */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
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
  const loading = ref(false)
  const error = ref<string | null>(null)
  const invalidCount = ref(0)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  const workspaceId = ref<string | null>(null)
  /** Verdadeiro quando há espaço ativo e os dados iniciais já chegaram: só então as escritas fazem sentido. */
  const ready = computed(() => workspaceId.value !== null && !loading.value)

  let subscriptions: Subscription[] = []
  let loaded = { tasks: false, projects: false, inbox: false }

  /** Passa a ouvir o espaço informado. Chamar de novo com o mesmo espaço não faz nada. */
  function start(id: string): void {
    if (id === workspaceId.value) return
    stop()
    workspaceId.value = id
    loading.value = true
    loaded = { tasks: false, projects: false, inbox: false }
    const fail = (message: string) => {
      error.value = message
      loading.value = false
    }
    const settle = (name: keyof typeof loaded) => {
      loaded[name] = true
      if (loaded.tasks && loaded.projects && loaded.inbox) loading.value = false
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
    ]
  }

  function stop(): void {
    for (const unsubscribe of subscriptions) unsubscribe()
    subscriptions = []
    workspaceId.value = null
    tasks.value = []
    projects.value = []
    inboxItems.value = []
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
      const keepMessage = cause instanceof ValidationError || cause instanceof ConflictError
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
      await createRecord(currentWorkspace(), 'tasks', id, {
        ...draft,
        id,
        workspaceId: currentWorkspace(),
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
      })
    }, 'Não foi possível criar a tarefa agora.')
  }

  /** Atualiza campos de uma tarefa com controle de versão. Recalcula busca e conclusão quando preciso. */
  async function updateTask(task: Task, changes: Partial<TaskDraft>): Promise<boolean> {
    return run(async () => {
      const merged = parseOrThrow(
        TaskDraftSchema.safeParse({
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          projectId: task.projectId,
          dueDate: task.dueDate,
          estimateMinutes: task.estimateMinutes,
          ...changes,
        }),
      )
      const now = new Date().toISOString()
      const patch: Record<string, unknown> = {
        ...merged,
        searchKey: searchKeyOf(merged.title, merged.description),
      }
      if (changes.status !== undefined) {
        patch.completedAt = merged.status === 'done' ? (task.completedAt ?? now) : null
      }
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

  function moveTask(task: Task, status: TaskStatus): Promise<boolean> {
    return updateTask(task, { status })
  }

  function toggleDone(task: Task): Promise<boolean> {
    return moveTask(task, task.status === 'done' ? 'todo' : 'done')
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

  // ---------- Projetos ----------

  async function createProject(input: ProjectDraft): Promise<boolean> {
    return run(async () => {
      const draft = parseOrThrow(ProjectDraftSchema.safeParse(input))
      const uid = currentUid()
      const now = new Date().toISOString()
      const id = newRecordId()
      await createRecord(currentWorkspace(), 'projects', id, {
        ...draft,
        id,
        workspaceId: currentWorkspace(),
        state: 'active',
        createdBy: uid,
        updatedBy: uid,
        createdAt: now,
        updatedAt: now,
        version: 0,
        schemaVersion: 1,
        searchKey: searchKeyOf(draft.title, draft.description),
        deletedAt: null,
      })
    }, 'Não foi possível criar o projeto agora.')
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
      const uid = currentUid()
      const now = new Date().toISOString()
      const id = newRecordId()
      await createRecord(currentWorkspace(), 'inboxItems', id, {
        id,
        workspaceId: currentWorkspace(),
        text: capture.text,
        url: capture.url,
        kind: capture.kind,
        state: 'active',
        createdBy: uid,
        updatedBy: uid,
        createdAt: now,
        updatedAt: now,
        version: 0,
        schemaVersion: 1,
        processedTaskId: null,
        searchKey: searchKeyOf(capture.text, capture.url ?? ''),
        deletedAt: null,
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
          ...draft,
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
    loading,
    error,
    invalidCount,
    actionError,
    isBusy,
    start,
    stop,
    createTask,
    updateTask,
    moveTask,
    toggleDone,
    trashTask,
    restoreTask,
    createProject,
    updateProject,
    setProjectState,
    captureInbox,
    processInbox,
    setInboxState,
  }
})
