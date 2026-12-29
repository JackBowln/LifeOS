import {
  InboxItemSchema,
  NoteSchema,
  ProjectSchema,
  searchKeyOf,
  TaskSchema,
  type WorkspaceRole,
} from '@lifeos/contracts'

/** Leitura de registros para fora do app: servidor MCP (ADR-149) e assistente (ADR-150). */

/** Registros lidos por tipo em cada busca. Acima disso a resposta avisa que está incompleta. */
export const SCAN_MAX = 500

/**
 * O que sai de cada tipo. `pick` valida e descarta o resto: autores, versões e anexos não saem.
 */
export const SUMMARY = {
  tasks: TaskSchema.pick({
    id: true,
    title: true,
    status: true,
    priority: true,
    dueDate: true,
    projectId: true,
    updatedAt: true,
  }),
  projects: ProjectSchema.pick({
    id: true,
    title: true,
    status: true,
    priority: true,
    startDate: true,
    dueDate: true,
    updatedAt: true,
  }),
  inbox: InboxItemSchema.pick({ id: true, text: true, url: true, kind: true, createdAt: true }),
  notes: NoteSchema.pick({ id: true, title: true, tags: true, updatedAt: true }),
}
export const DETAIL = {
  tasks: SUMMARY.tasks.extend(
    TaskSchema.pick({
      description: true,
      estimateMinutes: true,
      completedAt: true,
      labels: true,
      checklist: true,
      progress: true,
      blockedBy: true,
      recurrence: true,
      createdAt: true,
    }).shape,
  ),
  projects: SUMMARY.projects.extend(
    ProjectSchema.pick({ description: true, createdAt: true }).shape,
  ),
  inbox: SUMMARY.inbox,
  notes: SUMMARY.notes.extend(NoteSchema.pick({ body: true, createdAt: true }).shape),
}
export type RecordKind = keyof typeof SUMMARY

export const RECORD_COLLECTION: Record<RecordKind, string> = {
  tasks: 'tasks',
  projects: 'projects',
  inbox: 'inboxItems',
  notes: 'notes',
}

export interface RecordReader {
  role(workspaceId: string, uid: string): Promise<WorkspaceRole | null>
  /** Os mais recentes primeiro, inclusive arquivados e na lixeira. */
  recent(workspaceId: string, collection: string, limit: number): Promise<unknown[]>
  record(workspaceId: string, collection: string, id: string): Promise<unknown>
}

/** Ativo e com todas as palavras. Consulta vazia aceita qualquer registro ativo. */
export function matchesSearch(data: unknown, query: string, includeDone: boolean): boolean {
  const record = data as { state?: string; status?: string; searchKey?: string }
  if (record.state !== 'active') return false
  if (!includeDone && record.status === 'done') return false
  return searchKeyOf(query)
    .split(' ')
    .every((word) => (record.searchKey ?? '').includes(word))
}
