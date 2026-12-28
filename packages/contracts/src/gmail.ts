import { z } from 'zod'
import { UtcInstantSchema } from './primitives'

/**
 * Gmail (ADR-147): leitura na hora, sem guardar mensagens, e criação de rascunhos. O LifeOS nunca
 * envia: quem revisa e envia é a pessoa, no Gmail.
 */

export const GMAIL_READ_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly'
/** O Gmail não tem escopo só para rascunhos: este também permitiria enviar. */
export const GMAIL_DRAFT_SCOPE = 'https://www.googleapis.com/auth/gmail.compose'

export const GMAIL_QUERY_MAX = 200
export const GMAIL_RECIPIENTS_MAX = 20
export const GMAIL_SUBJECT_MAX = 250
export const GMAIL_DRAFT_BODY_MAX = 50_000
/** Limite do corpo lido, somando as partes. O resto fica no Gmail. */
export const GMAIL_BODY_MAX = 200_000

/** Entra no caminho da chamada ao Gmail: outro caractere levaria a outro endereço. */
export const GmailMessageIdSchema = z
  .string()
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, 'Mensagem inválida')

export const GmailMessagesInputSchema = z.object({
  /** Mesma sintaxe da busca do Gmail. Vazia, lista a caixa de entrada. */
  query: z.string().trim().max(GMAIL_QUERY_MAX).default(''),
  pageToken: z.string().min(1).max(500).nullable().default(null),
})
export type GmailMessagesInput = z.infer<typeof GmailMessagesInputSchema>

const GmailSummarySchema = z.object({
  id: GmailMessageIdSchema,
  from: z.string().max(300),
  subject: z.string().max(500),
  date: UtcInstantSchema,
  unread: z.boolean(),
})

export const GmailListItemSchema = GmailSummarySchema.extend({
  /** Começo do texto, com os caracteres especiais escapados como em HTML. */
  snippet: z.string().max(500),
})
export type GmailListItem = z.infer<typeof GmailListItemSchema>

export const GmailMessagesSchema = z.object({
  connected: z.boolean(),
  /** Falso quando a pessoa desmarcou a permissão de rascunhos no Google. */
  canDraft: z.boolean(),
  messages: z.array(GmailListItemSchema),
  nextPageToken: z.string().max(500).nullable(),
})
export type GmailMessages = z.infer<typeof GmailMessagesSchema>

export const GmailMessageInputSchema = z.object({ id: GmailMessageIdSchema })

export const GmailMessageSchema = GmailSummarySchema.extend({
  to: z.string().max(1000),
  /** Conteúdo de terceiros: `html` nunca vai para a página, só o texto tirado dele. */
  content: z.array(z.object({ kind: z.enum(['text', 'html']), value: z.string() })),
  truncated: z.boolean(),
  attachments: z.array(z.string().max(300)),
})
export type GmailMessage = z.infer<typeof GmailMessageSchema>

/** Nula quando a mensagem não está mais no Gmail. */
export const GmailMessageResultSchema = z.object({ message: GmailMessageSchema.nullable() })

export const GmailDraftInputSchema = z
  .object({
    to: z
      .array(z.email('Confira os endereços de e-mail'))
      .max(GMAIL_RECIPIENTS_MAX, `Use até ${GMAIL_RECIPIENTS_MAX} destinatários`),
    subject: z
      .string()
      .trim()
      .max(GMAIL_SUBJECT_MAX, `Use até ${GMAIL_SUBJECT_MAX} caracteres no assunto`)
      .regex(/^\P{Cc}*$/u, 'O assunto precisa ficar em uma linha'),
    body: z
      .string()
      .max(GMAIL_DRAFT_BODY_MAX, `Use até ${GMAIL_DRAFT_BODY_MAX} caracteres na mensagem`),
  })
  .refine((draft) => draft.to.length > 0 || draft.subject !== '' || draft.body.trim() !== '', {
    message: 'Preencha ao menos um campo',
  })
export type GmailDraftInput = z.infer<typeof GmailDraftInputSchema>
