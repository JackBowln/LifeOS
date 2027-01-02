import { z } from 'zod'
import { SCHEMA_VERSION, UtcInstantSchema } from './primitives'

/** Papéis em um espaço. "owner" nunca é concedido por convite: é definido na criação. */
export const WorkspaceRoleSchema = z.enum(['owner', 'editor', 'viewer'])
export type WorkspaceRole = z.infer<typeof WorkspaceRoleSchema>

export const InvitableRoleSchema = z.enum(['editor', 'viewer'])
export type InvitableRole = z.infer<typeof InvitableRoleSchema>

export const WorkspaceTypeSchema = z.enum(['personal', 'shared'])
export type WorkspaceType = z.infer<typeof WorkspaceTypeSchema>

/** E-mail normalizado (sem espaços, minúsculas). Comparação de convites usa esta forma. */
export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254))

/** Identificadores de espaço: personais são "personal-<uid>", compartilhados são aleatórios. */
export const WorkspaceIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/, 'Identificador inválido')

export const UidSchema = z.string().min(1).max(128)

/** Token de convite: 32 bytes em base64url (43 caracteres). Nunca é armazenado em claro. */
export const InviteTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'Convite inválido')

/** Identificador do convite no banco: SHA-256 do token, em hexadecimal. */
export const InviteIdSchema = z.string().regex(/^[a-f0-9]{64}$/, 'Convite inválido')

export const WorkspaceNameSchema = z.string().trim().min(2, 'Use pelo menos 2 caracteres').max(60)

export const WorkspaceSchema = z.object({
  id: WorkspaceIdSchema,
  type: WorkspaceTypeSchema,
  name: WorkspaceNameSchema,
  ownerUid: UidSchema,
  createdAt: UtcInstantSchema,
  updatedAt: UtcInstantSchema,
  schemaVersion: z.literal(SCHEMA_VERSION),
  /** Desde quando o dono deixa o assistente de IA ler este espaço compartilhado (ADR-150). */
  assistantAt: UtcInstantSchema.nullable().optional(),
})
export type Workspace = z.infer<typeof WorkspaceSchema>

/** Membro de um espaço: documento em workspaces/{id}/members/{uid}. */
export const MemberSchema = z.object({
  uid: UidSchema,
  role: WorkspaceRoleSchema,
  joinedAt: UtcInstantSchema,
  addedBy: UidSchema,
  schemaVersion: z.literal(SCHEMA_VERSION),
})
export type Member = z.infer<typeof MemberSchema>

/** Índice do usuário para listar seus espaços: users/{uid}/memberships/{workspaceId}. */
export const MembershipSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  role: WorkspaceRoleSchema,
  joinedAt: UtcInstantSchema,
  schemaVersion: z.literal(SCHEMA_VERSION),
})
export type Membership = z.infer<typeof MembershipSchema>

export const InviteStatusSchema = z.enum(['pending', 'accepted', 'revoked'])
export type InviteStatus = z.infer<typeof InviteStatusSchema>

/** Convite: workspaces e convites são server-only; o cliente nunca lê esta coleção. */
export const InviteSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  emailLower: EmailSchema,
  role: InvitableRoleSchema,
  status: InviteStatusSchema,
  createdBy: UidSchema,
  createdAt: UtcInstantSchema,
  expiresAt: UtcInstantSchema,
  acceptedBy: UidSchema.nullable(),
  acceptedAt: UtcInstantSchema.nullable(),
  /** Pessoa da Casa que passa a representar quem aceitar (ADR-089). Nulo: convite só para o espaço. */
  casaPersonId: WorkspaceIdSchema.nullable().default(null),
  schemaVersion: z.literal(SCHEMA_VERSION),
})
export type Invite = z.infer<typeof InviteSchema>

/** Validade padrão de um convite: 7 dias. */
export const INVITE_TTL_DAYS = 7

// ---- Entradas dos endpoints (validadas no servidor, nunca confiadas ao cliente) ----

export const CreateSharedSpaceInputSchema = z.object({ name: WorkspaceNameSchema })

export const CreateInviteInputSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  email: EmailSchema,
  role: InvitableRoleSchema,
  casaPersonId: WorkspaceIdSchema.optional(),
})

export const AcceptInviteInputSchema = z.object({ token: InviteTokenSchema })

export const RevokeInviteInputSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  inviteId: InviteIdSchema,
})

export const ChangeMemberRoleInputSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  targetUid: UidSchema,
  role: InvitableRoleSchema,
})

export const RemoveMemberInputSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  targetUid: UidSchema,
})

export const LeaveSpaceInputSchema = z.object({ workspaceId: WorkspaceIdSchema })

export const TransferSpaceInputSchema = RemoveMemberInputSchema

/** `name`: o nome do espaço, digitado por quem exclui. O servidor confere de novo. */
export const DeleteSpaceInputSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  name: z.string().trim().max(60),
})
export type DeleteSpaceInput = z.infer<typeof DeleteSpaceInputSchema>

/** Sem `workspaceId`, a parte pessoal da conta. Com ele, um espaço de que a pessoa é membro. */
export const ExportMyDataInputSchema = z.object({ workspaceId: WorkspaceIdSchema.optional() })

/** Uma parte da exportação. Anexos vão só pelo caminho: o navegador baixa cada um. */
export interface ExportedPart {
  documents: { path: string; data: Record<string, unknown> }[]
  files: string[]
}

/** `email`: o da conta, digitado por quem exclui. O servidor confere de novo. */
export const DeleteMyAccountInputSchema = z.object({ email: z.string().trim().max(320) })

export const ListSpaceInvitesInputSchema = z.object({ workspaceId: WorkspaceIdSchema })

export interface PendingInvite {
  inviteId: string
  email: string
  role: InvitableRole
  expiresAt: string
}

/** Só para o dono (ADR-158). */
export interface SpaceInvites {
  /** Ainda válidos, do que vence antes ao que vence depois. */
  pending: PendingInvite[]
  /** E-mail que quem chama convidou, por uid de quem aceitou: serve para reconhecer os membros. */
  invitedByYou: Record<string, string>
}

/** `after`: o `next` da página anterior. */
export const SpaceAuditInputSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  after: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,80}$/, 'Identificador inválido')
    .optional(),
})
export type SpaceAuditInput = z.infer<typeof SpaceAuditInputSchema>

/** O que o dono vê de um registro de auditoria (ADR-157): sem uid, e-mail nem os demais metadados. */
export interface SpaceAuditEntry {
  id: string
  action: string
  at: string
  byYou: boolean
  /** Papel dado no convite ou na mudança de papel. */
  role: InvitableRole | null
}

export interface SpaceAuditPage {
  /** Do mais recente para o mais antigo. */
  entries: SpaceAuditEntry[]
  next: string | null
}

/** Códigos de erro estáveis do domínio de espaços (usados pelo cliente para mensagens). */
export const SpaceErrorCodes = [
  'space.not_found',
  'space.forbidden',
  'space.personal_locked',
  'space.last_owner',
  'space.invalid_target',
  'space.quota_exceeded',
  'space.target_quota',
  'space.name_mismatch',
  'invite.invalid',
  'invite.expired',
  'invite.already_used',
  'invite.email_mismatch',
  'invite.email_unverified',
  'invite.revoked',
  'invite.limit_reached',
  'validation.failed',
  'receipt.invalid_image',
  'receipt.quota_exceeded',
  'casa.split_mismatch',
  'casa.item_invalid',
  'casa.total_invalid',
  'casa.extras_invalid',
  'casa.payers_mismatch',
  'casa.person_invalid',
  'casa.group_invalid',
  'casa.version_conflict',
  'casa.list_changed',
  'casa.list_missing',
  'casa.link_invalid',
  'casa.item_gone',
  'casa.person_linked',
  'casa.account_linked',
  'casa.menu_missing',
  'casa.guest_left',
  'casa.guests_full',
  'mail.not_configured',
  'mail.no_recipients',
  'mail.sender_unverified',
  'mail.quota_exceeded',
  'mail.refused',
  'mcp.limit_reached',
  'mcp.record_missing',
  'assistant.disabled',
  'assistant.off',
  'assistant.month_reached',
  'assistant.day_reached',
  'assistant.unavailable',
  'assistant.conversation_full',
  'assistant.conversation_missing',
  'assistant.capture_missing',
  'account.owns_spaces',
  'account.login_required',
  'account.email_mismatch',
] as const
export type SpaceErrorCode = (typeof SpaceErrorCodes)[number]
