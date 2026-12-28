import { z } from 'zod'
import { SCHEMA_VERSION, UtcInstantSchema } from './primitives'
import { InviteTokenSchema, WorkspaceIdSchema } from './spaces'

/**
 * E-mails que a pessoa aceitou receber: emailPreferences/{uid} (ADR-145). Sem documento, ou com
 * documento inválido, nada é enviado.
 */
export const EmailPreferencesSchema = z.object({
  /** Resumo diário de prazos. */
  digest: z.boolean(),
  /** Hora cheia do resumo, no fuso das preferências da conta. */
  digestHour: z.number().int().min(0).max(23),
  /** Cardápio que alguém do espaço envia aos membros. */
  casaMenu: z.boolean(),
  updatedAt: UtcInstantSchema,
  schemaVersion: z.literal(SCHEMA_VERSION),
})
export type EmailPreferences = z.infer<typeof EmailPreferencesSchema>

/** Convites que uma pessoa pode enviar por e-mail em um dia. A cota do serviço é de todos. */
export const INVITE_EMAILS_PER_DAY = 10

/** O token só existe em claro com quem criou o convite; o endereço vem do convite gravado. */
export const SendInviteEmailInputSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  token: InviteTokenSchema,
})
export type SendInviteEmailInput = z.infer<typeof SendInviteEmailInputSchema>
