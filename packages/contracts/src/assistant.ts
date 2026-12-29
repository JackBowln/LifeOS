import { z } from 'zod'
import { CivilDateSchema, UtcInstantSchema } from './primitives'
import { WorkspaceIdSchema, type WorkspaceType } from './spaces'
import { INBOX_TEXT_MAX } from './work'

/** Assistente com chat e busca por significado (ADR-150). Tudo passa pelo servidor. */
export const ASSISTANT_KINDS = ['tasks', 'projects', 'inbox', 'notes', 'items'] as const
export const AssistantKindSchema = z.enum(ASSISTANT_KINDS)
export type AssistantKind = z.infer<typeof AssistantKindSchema>

/** Tetos decididos pelo dono. O do mês vale para o app inteiro. */
export const ASSISTANT_DAILY_QUESTIONS = 30
export const ASSISTANT_MONTHLY_USD_MAX = 5

export const ASSISTANT_QUESTION_MAX = 2000
export const ASSISTANT_ANSWER_MAX = 8000
/** A conversa inteira cabe em um documento, com folga para o limite de 1 MiB. */
export const ASSISTANT_TURNS_MAX = 20
export const ASSISTANT_CONVERSATIONS_SHOWN = 100

/** Registro de onde a resposta veio. O servidor só cita o que ele mesmo leu para a pergunta. */
export const AssistantSourceSchema = z.object({
  kind: AssistantKindSchema,
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  collectionId: z.string().nullable(),
  title: z.string(),
})
export type AssistantSource = z.infer<typeof AssistantSourceSchema>

export const AssistantCaptureSchema = z.object({
  text: z.string().min(1).max(INBOX_TEXT_MAX),
  status: z.enum(['pending', 'created', 'dismissed']),
})

export const AssistantTurnSchema = z.object({
  id: z.string().min(1),
  at: UtcInstantSchema,
  question: z.string().min(1).max(ASSISTANT_QUESTION_MAX),
  /** Texto simples. `[1]` aponta para a primeira fonte. */
  answer: z.string().max(ASSISTANT_ANSWER_MAX),
  /** `unsourced`: não veio dos registros. `not_found`: procurou e nada serviu. */
  origin: z.enum(['records', 'unsourced', 'not_found']),
  sources: z.array(AssistantSourceSchema),
  /** Espaços lidos: se um deixar de ser permitido, este trecho não volta a sair do app. */
  workspaceIds: z.array(z.string()),
  /** Havia mais registros do que o servidor leu. */
  incomplete: z.boolean(),
  capture: AssistantCaptureSchema.nullable(),
})
export type AssistantTurn = z.infer<typeof AssistantTurnSchema>

/** Guardada em users/{uid}/assistantConversations/{id}. Só o servidor lê e grava. */
export const AssistantConversationSchema = z.object({
  title: z.string().min(1),
  createdAt: UtcInstantSchema,
  updatedAt: UtcInstantSchema,
  turns: z.array(AssistantTurnSchema).max(ASSISTANT_TURNS_MAX),
})
export type AssistantConversation = z.infer<typeof AssistantConversationSchema>

export const AssistantSettingsSchema = z.object({
  enabled: z.boolean(),
  /** Busca por significado: opcional e desligada até a pessoa escolher. */
  semantic: z.boolean(),
})
export type AssistantSettings = z.infer<typeof AssistantSettingsSchema>

const ConversationIdSchema = z.string().regex(/^[\w-]{1,64}$/)
const QuestionSchema = z
  .string()
  .trim()
  .min(1, 'Escreva a pergunta')
  .max(ASSISTANT_QUESTION_MAX, `Use até ${ASSISTANT_QUESTION_MAX} caracteres`)

export const AskAssistantInputSchema = z.object({
  conversationId: ConversationIdSchema.nullable(),
  question: QuestionSchema,
  /** Hoje, no fuso da pessoa. */
  today: CivilDateSchema,
})
export type AskAssistantInput = z.infer<typeof AskAssistantInputSchema>

export const SearchByMeaningInputSchema = z.object({ query: QuestionSchema })
export const AssistantConversationInputSchema = z.object({ id: ConversationIdSchema })
/** Sem id, apaga todas. */
export const DeleteAssistantConversationInputSchema = z.object({
  id: ConversationIdSchema.nullable(),
})
export const AuthorizeAssistantSpaceInputSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  allowed: z.boolean(),
})
export const ResolveAssistantCaptureInputSchema = z.object({
  conversationId: ConversationIdSchema,
  turnId: ConversationIdSchema,
  accept: z.boolean(),
})
export type ResolveAssistantCaptureInput = z.infer<typeof ResolveAssistantCaptureInputSchema>

export interface AssistantSpace {
  id: string
  name: string
  type: WorkspaceType
  /** O assistente pode ler este espaço quando a pessoa liga o recurso. */
  allowed: boolean
  canAuthorize: boolean
}

export interface AssistantUsage {
  questionsToday: number
  monthReached: boolean
}

export interface AssistantOverview extends AssistantSettings {
  /** Falso enquanto o servidor não tem orçamento definido. */
  available: boolean
  spaces: AssistantSpace[]
  usage: AssistantUsage
  conversations: { id: string; title: string; updatedAt: string }[]
}

export interface AssistantReply {
  conversationId: string
  title: string
  turn: AssistantTurn
}

export interface MeaningSearchResult {
  results: AssistantSource[]
  incomplete: boolean
}
