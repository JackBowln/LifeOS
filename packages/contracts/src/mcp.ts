import { z } from 'zod'
import { SCHEMA_VERSION, UtcInstantSchema } from './primitives'
import { InviteIdSchema, WorkspaceIdSchema } from './spaces'

/**
 * Acesso de um assistente de IA pelo servidor MCP (ADR-149). Cada acesso tem um token próprio, os
 * espaços escolhidos e só as permissões marcadas. O servidor confere tudo de novo a cada chamada.
 */
export const MCP_SCOPES = [
  'tasks:read',
  'projects:read',
  'inbox:read',
  'notes:read',
  'inbox:write',
] as const
export const McpScopeSchema = z.enum(MCP_SCOPES)
export type McpScope = z.infer<typeof McpScopeSchema>

export const MCP_ACCESS_DAYS = 90
export const MCP_ACCESS_MAX = 10
export const MCP_NAME_MAX = 60
export const MCP_SPACES_MAX = 20

const unique = (values: string[]) => new Set(values).size === values.length

const AccessFields = {
  name: z
    .string()
    .trim()
    .min(1, 'Dê um nome ao acesso')
    .max(MCP_NAME_MAX, `Use até ${MCP_NAME_MAX} caracteres`),
  scopes: z.array(McpScopeSchema).min(1, 'Marque ao menos uma permissão').refine(unique),
  workspaceIds: z
    .array(WorkspaceIdSchema)
    .min(1, 'Marque ao menos um espaço')
    .max(MCP_SPACES_MAX, `Marque até ${MCP_SPACES_MAX} espaços`)
    .refine(unique),
}

export const CreateMcpAccessInputSchema = z.object(AccessFields)
export type CreateMcpAccessInput = z.infer<typeof CreateMcpAccessInputSchema>

/** Guardado em mcpAccess/{hash do token}. Só o servidor lê e grava. */
export const McpAccessSchema = z.object({
  ...AccessFields,
  uid: z.string().min(1),
  createdAt: UtcInstantSchema,
  expiresAt: UtcInstantSchema,
  lastUsedAt: UtcInstantSchema.nullable(),
  schemaVersion: z.literal(SCHEMA_VERSION),
})
export type McpAccess = z.infer<typeof McpAccessSchema>

/** O id é o hash do token, como nos convites. */
export const RevokeMcpAccessInputSchema = z.object({ id: InviteIdSchema })

/** O que a tela mostra. `ended`: as sessões da conta foram encerradas ou a senha mudou. */
export interface McpAccessSummary extends Omit<McpAccess, 'uid' | 'schemaVersion'> {
  id: string
  status: 'active' | 'expired' | 'ended'
}

export interface CreatedMcpAccess {
  /** Aparece uma única vez: o banco guarda só o hash. */
  token: string
  access: McpAccessSummary
}
