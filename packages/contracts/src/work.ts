import { z } from 'zod'
import { CivilDateSchema, UtcInstantSchema } from './primitives'
import { RecordBaseSchema } from './records'
import { AttachmentSchema, IMAGE_CONTENT_TYPES } from './attachments'

/** Status padrão do Kanban (Caixa de entrada é um módulo próprio, com itens em inboxItems). */
export const TASK_STATUSES = ['todo', 'planned', 'doing', 'waiting', 'done'] as const
export const TaskStatusSchema = z.enum(TASK_STATUSES)
export type TaskStatus = z.infer<typeof TaskStatusSchema>

export const PRIORITIES = ['none', 'low', 'medium', 'high'] as const
export const PrioritySchema = z.enum(PRIORITIES)
export type Priority = z.infer<typeof PrioritySchema>

/** Repetição de uma tarefa: ao concluir, a próxima ocorrência fica para `interval` dias/semanas/meses depois do prazo. */
export const RECURRENCE_UNITS = ['day', 'week', 'month'] as const
export const RecurrenceSchema = z.object({
  unit: z.enum(RECURRENCE_UNITS),
  interval: z.number().int().min(1).max(365),
})
export type Recurrence = z.infer<typeof RecurrenceSchema>

export const TASK_ORIGINS = ['manual', 'inbox'] as const
export const TaskOriginSchema = z.enum(TASK_ORIGINS)

export const PROJECT_STATUSES = ['planned', 'active', 'paused', 'done'] as const
export const ProjectStatusSchema = z.enum(PROJECT_STATUSES)
export type ProjectStatus = z.infer<typeof ProjectStatusSchema>

export const INBOX_KINDS = ['note', 'link', 'idea', 'task'] as const
export const InboxKindSchema = z.enum(INBOX_KINDS)
export type InboxKind = z.infer<typeof InboxKindSchema>

export const TITLE_MAX = 200
export const DESCRIPTION_MAX = 5000
export const INBOX_TEXT_MAX = 2000
/** Mesmo limite de `searchKey` nas regras do Firestore. */
export const SEARCH_KEY_MAX = 5000
export const ESTIMATE_MAX_MINUTES = 100_000
export const MAX_DEPENDENCIES = 50

const TitleSchema = z
  .string()
  .trim()
  .min(1, 'Informe um título')
  .max(TITLE_MAX, `Use até ${TITLE_MAX} caracteres`)
const DescriptionSchema = z.string().max(DESCRIPTION_MAX, `Use até ${DESCRIPTION_MAX} caracteres`)
const OptionalId = z.string().min(1).nullable()

/**
 * Chave de busca normalizada: sem acentos, minúscula, espaços simples.
 * Gravada no próprio documento para buscas sem índice externo (Fase 2).
 * Cortada no limite das regras: o texto além dele é salvo, mas não entra na busca.
 */
export function searchKeyOf(...parts: (string | null | undefined)[]): string {
  return parts
    .filter((part): part is string => typeof part === 'string' && part.length > 0)
    .join(' ')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, SEARCH_KEY_MAX)
}

/** Lista de ids de tarefas que bloqueiam outra. Sem duplicatas e sem exceder o limite. */
export const TaskDependenciesSchema = z
  .array(z.string().min(1))
  .max(MAX_DEPENDENCIES, `Use até ${MAX_DEPENDENCIES} dependências por tarefa`)

// ---------- Aparência do cartão: capa, etiquetas e progresso (ADR-093) ----------

export const TASK_LABELS_MAX = 5
export const TASK_LABEL_NAME_MAX = 30
export const TASK_CHECKLIST_MAX = 30
/** Cores de identificação do tema (tokens `--hue-*`). A cor nunca vai sozinha: a etiqueta tem nome. */
export const TASK_LABEL_COLORS = ['teal', 'indigo', 'amber', 'rose', 'sky', 'violet'] as const
export type TaskLabelColor = (typeof TASK_LABEL_COLORS)[number]

export const TaskLabelSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Dê um nome à etiqueta')
    .max(TASK_LABEL_NAME_MAX, `Use até ${TASK_LABEL_NAME_MAX} caracteres na etiqueta`),
  color: z.enum(TASK_LABEL_COLORS),
})
export type TaskLabel = z.infer<typeof TaskLabelSchema>

export const ChecklistItemSchema = z.object({
  id: z.string().min(1).max(64),
  text: z
    .string()
    .trim()
    .min(1, 'Escreva o passo')
    .max(TITLE_MAX, `Use até ${TITLE_MAX} caracteres`),
  done: z.boolean(),
})
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>

/**
 * Campos do cartão. Opcionais em documentos antigos e, como `blockedBy`, fora de TaskDraftSchema:
 * edições comuns não os apagam. Com checklist, o progresso vem dela; `progress` vale sem checklist.
 */
export const TaskCardSchema = z.object({
  cover: AttachmentSchema.refine(
    (cover) => (IMAGE_CONTENT_TYPES as readonly string[]).includes(cover.contentType),
    'A capa precisa ser uma imagem',
  )
    .nullable()
    .default(null),
  labels: z
    .array(TaskLabelSchema)
    .max(TASK_LABELS_MAX, `Use até ${TASK_LABELS_MAX} etiquetas por tarefa`)
    .refine(
      (labels) =>
        new Set(labels.map((label) => label.name.toLocaleLowerCase('pt-BR'))).size ===
        labels.length,
      'Esta tarefa já tem uma etiqueta com esse nome',
    )
    .default([]),
  checklist: z
    .array(ChecklistItemSchema)
    .max(TASK_CHECKLIST_MAX, `Use até ${TASK_CHECKLIST_MAX} passos por tarefa`)
    .default([]),
  progress: z
    .number('Use um número de 0 a 100')
    .int('Use um número inteiro de 0 a 100')
    .min(0, 'Use um número de 0 a 100')
    .max(100, 'Use um número de 0 a 100')
    .nullable()
    .default(null),
})
export type TaskCard = z.infer<typeof TaskCardSchema>

/** Mesmo limite das regras do Firestore. */
export const TASK_ORDER_LIMIT = 1e12

/** Dados editáveis de uma tarefa, vindos do formulário. Campos de autoria não entram aqui. */
export const TaskDraftSchema = z
  .object({
    title: TitleSchema,
    description: DescriptionSchema.default(''),
    status: TaskStatusSchema.default('todo'),
    priority: PrioritySchema.default('none'),
    projectId: OptionalId.default(null),
    dueDate: CivilDateSchema.nullable().default(null),
    estimateMinutes: z.number().int().min(0).max(ESTIMATE_MAX_MINUTES).nullable().default(null),
    recurrence: RecurrenceSchema.nullable().default(null),
  })
  .superRefine((draft, ctx) => {
    if (draft.recurrence && !draft.dueDate)
      ctx.addIssue({
        code: 'custom',
        path: ['recurrence'],
        message: 'Defina um prazo para repetir a tarefa',
      })
  })
export type TaskDraft = z.infer<typeof TaskDraftSchema>

export const TaskSchema = RecordBaseSchema.extend({
  title: TitleSchema,
  description: DescriptionSchema,
  status: TaskStatusSchema,
  priority: PrioritySchema,
  projectId: OptionalId,
  dueDate: CivilDateSchema.nullable(),
  estimateMinutes: z.number().int().min(0).max(ESTIMATE_MAX_MINUTES).nullable(),
  completedAt: UtcInstantSchema.nullable(),
  origin: TaskOriginSchema,
  /**
   * Tarefas que precisam estar concluídas antes desta. Opcional em documentos antigos (padrão []).
   * Não entra em TaskDraftSchema: só setDependencies altera o campo, para edições comuns não o apagarem.
   */
  blockedBy: TaskDependenciesSchema.default([]),
  ...TaskCardSchema.shape,
  /** Posição manual na coluna do Kanban (ADR-094). Nula = ordem automática, depois das manuais. */
  order: z.number().min(-TASK_ORDER_LIMIT).max(TASK_ORDER_LIMIT).nullable().default(null),
  recurrence: RecurrenceSchema.nullable().default(null),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type Task = z.infer<typeof TaskSchema>

export const TEMPLATE_TASKS_MAX = 50

/** Modelo de projeto criado pelo usuário: nome, descrição e as tarefas que ele cria. */
export const ProjectTemplateDraftSchema = z.object({
  name: TitleSchema,
  description: DescriptionSchema.default(''),
  tasks: z
    .array(TitleSchema)
    .min(1, 'Inclua ao menos uma tarefa no modelo')
    .max(TEMPLATE_TASKS_MAX, `Use até ${TEMPLATE_TASKS_MAX} tarefas por modelo`),
})
export type ProjectTemplateDraft = z.infer<typeof ProjectTemplateDraftSchema>

export const ProjectTemplateSchema = RecordBaseSchema.extend({
  name: TitleSchema,
  description: DescriptionSchema,
  tasks: z.array(TitleSchema).max(TEMPLATE_TASKS_MAX),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type SavedProjectTemplate = z.infer<typeof ProjectTemplateSchema>

/** Visões de tarefas: Kanban e recortes de lista. A ordem é a das abas na tela. */
export const TASK_VIEWS = [
  'board',
  'list',
  'table',
  'upcoming',
  'overdue',
  'waiting',
  'backlog',
] as const
export type TaskViewId = (typeof TASK_VIEWS)[number]

/**
 * Filtro salvo na tela de tarefas: visão, busca e filtros. Fica nas preferências da conta (ADR-038),
 * preso a um espaço pelo workspaceId.
 */
export const SAVED_FILTERS_MAX = 20
export const SavedTaskFilterSchema = z.object({
  id: z.string().min(1).max(64),
  name: z
    .string()
    .trim()
    .min(1, 'Dê um nome ao filtro')
    .max(TITLE_MAX, `Use até ${TITLE_MAX} caracteres`),
  workspaceId: z.string().min(1).max(128),
  view: z.enum(TASK_VIEWS),
  query: z.string().max(TITLE_MAX),
  priority: z.union([z.literal('all'), PrioritySchema]),
  projectId: z.string().min(1).nullable(),
})
export type SavedTaskFilter = z.infer<typeof SavedTaskFilterSchema>

/**
 * Versão anterior de uma tarefa, guardada em tasks/{id}/history a cada alteração.
 * `version` é a versão que foi substituída (0 = criação); a entrada é imutável.
 */
export const TaskVersionSchema = z.object({
  version: z.number().int().min(0),
  title: TitleSchema,
  description: DescriptionSchema,
  status: TaskStatusSchema,
  priority: PrioritySchema,
  projectId: OptionalId,
  dueDate: CivilDateSchema.nullable(),
  estimateMinutes: z.number().int().min(0).max(ESTIMATE_MAX_MINUTES).nullable(),
  state: z.enum(['active', 'archived', 'deleted']),
  deletedAt: UtcInstantSchema.nullable(),
  updatedBy: z.string().min(1),
  updatedAt: UtcInstantSchema,
})
export type TaskVersion = z.infer<typeof TaskVersionSchema>

/** Versão anterior de um projeto (histórico, ADR-035). */
export const ProjectVersionSchema = z.object({
  version: z.number().int().min(0),
  title: TitleSchema,
  description: DescriptionSchema,
  status: ProjectStatusSchema,
  priority: PrioritySchema,
  startDate: CivilDateSchema.nullable(),
  dueDate: CivilDateSchema.nullable(),
  state: z.enum(['active', 'archived', 'deleted']),
  deletedAt: UtcInstantSchema.nullable(),
  updatedBy: z.string().min(1),
  updatedAt: UtcInstantSchema,
})
export type ProjectVersion = z.infer<typeof ProjectVersionSchema>

/** Versão anterior de um item da caixa de entrada (histórico, ADR-035). */
export const InboxVersionSchema = z.object({
  version: z.number().int().min(0),
  text: z.string().min(1).max(INBOX_TEXT_MAX),
  url: z.string().nullable(),
  kind: InboxKindSchema,
  processedTaskId: z.string().min(1).nullable(),
  state: z.enum(['active', 'archived', 'deleted']),
  deletedAt: UtcInstantSchema.nullable(),
  updatedBy: z.string().min(1),
  updatedAt: UtcInstantSchema,
})
export type InboxVersion = z.infer<typeof InboxVersionSchema>

export const ProjectDraftSchema = z.object({
  title: TitleSchema,
  description: DescriptionSchema.default(''),
  status: ProjectStatusSchema.default('planned'),
  priority: PrioritySchema.default('none'),
  startDate: CivilDateSchema.nullable().default(null),
  dueDate: CivilDateSchema.nullable().default(null),
})
export type ProjectDraft = z.infer<typeof ProjectDraftSchema>

export const ProjectSchema = RecordBaseSchema.extend({
  title: TitleSchema,
  description: DescriptionSchema,
  status: ProjectStatusSchema,
  priority: PrioritySchema,
  startDate: CivilDateSchema.nullable(),
  dueDate: CivilDateSchema.nullable(),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type Project = z.infer<typeof ProjectSchema>

const OptionalHttpUrl = z
  .string()
  .trim()
  .max(2000, 'Use um link de até 2000 caracteres')
  .regex(/^https?:\/\/[^\s/?#]+\S*$/i, 'Use um link que comece com http:// ou https://')

/** Captura rápida: texto livre, com link opcional. */
export const InboxCaptureSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Escreva algo para capturar')
    .max(INBOX_TEXT_MAX, `Use até ${INBOX_TEXT_MAX} caracteres`),
  url: OptionalHttpUrl.nullable().default(null),
  kind: InboxKindSchema.default('note'),
})
export type InboxCapture = z.infer<typeof InboxCaptureSchema>

export const InboxItemSchema = RecordBaseSchema.extend({
  text: z.string().min(1).max(INBOX_TEXT_MAX),
  url: z.string().nullable(),
  kind: InboxKindSchema,
  /** Tarefa criada a partir deste item (processamento). */
  processedTaskId: z.string().min(1).nullable(),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type InboxItem = z.infer<typeof InboxItemSchema>

/** Item novo da caixa de entrada, no formato que as regras do Firestore exigem. */
export function newInboxItem(
  capture: InboxCapture,
  record: { id: string; workspaceId: string; uid: string; now: string },
): InboxItem {
  return {
    id: record.id,
    workspaceId: record.workspaceId,
    text: capture.text,
    url: capture.url,
    kind: capture.kind,
    state: 'active',
    createdBy: record.uid,
    updatedBy: record.uid,
    createdAt: record.now,
    updatedAt: record.now,
    version: 0,
    schemaVersion: 1,
    processedTaskId: null,
    searchKey: searchKeyOf(capture.text, capture.url ?? ''),
    deletedAt: null,
  }
}

/** Texto de uma página capturada: título na primeira linha (vira o título da tarefa) e o trecho selecionado. */
export function pageCaptureText(title: string, selection: string): string {
  return (
    [title.trim(), selection.trim()]
      .filter(Boolean)
      .join('\n\n')
      .slice(0, INBOX_TEXT_MAX)
      // O corte pode partir um emoji ao meio, e o Firestore recusa a metade.
      .replace(/[\uD800-\uDBFF]$/, '')
  )
}

const CAPTURE_HASH = '#captura='

/** Captura no fim do endereço do app, depois do `#`: o navegador não envia essa parte ao servidor. */
export function inboxCaptureHash(capture: InboxCapture): string {
  return CAPTURE_HASH + encodeURIComponent(JSON.stringify(capture))
}

/** Lê a captura do `route.hash`, que o roteador já decodificou. Endereço adulterado vale como nada. */
export function parseInboxCaptureHash(hash: string): InboxCapture | null {
  if (!hash.startsWith(CAPTURE_HASH)) return null
  try {
    return InboxCaptureSchema.parse(JSON.parse(hash.slice(CAPTURE_HASH.length)))
  } catch {
    return null
  }
}

/** Mapa de categorias: o que conta como "em aberto", "concluído" ou "atrasado" nas telas. */
export function isTaskDone(task: Pick<Task, 'status'>): boolean {
  return task.status === 'done'
}
