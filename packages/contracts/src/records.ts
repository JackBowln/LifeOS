import { z } from 'zod'
import { SCHEMA_VERSION, UtcInstantSchema } from './primitives'

/** Estados possíveis de um registro dentro de um espaço. Exclusão é lógica (lixeira). */
export const RecordStateSchema = z.enum(['active', 'archived', 'deleted'])
export type RecordState = z.infer<typeof RecordStateSchema>

/**
 * Campos comuns a todo registro de espaço. Campos de autoria são preenchidos pelo backend;
 * o cliente nunca é fonte de verdade para owner, papel ou workspaceId.
 */
export const RecordBaseSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().min(1),
  state: RecordStateSchema.default('active'),
  createdBy: z.string().min(1),
  updatedBy: z.string().min(1),
  createdAt: UtcInstantSchema,
  updatedAt: UtcInstantSchema,
  /** Incrementado a cada escrita; usado para controle de concorrência otimista. */
  version: z.number().int().nonnegative(),
  schemaVersion: z.literal(SCHEMA_VERSION),
})
export type RecordBase = z.infer<typeof RecordBaseSchema>

/** Formato de erro padronizado devolvido pela API e exibido na interface. */
export const AppErrorSchema = z.object({
  code: z.string().regex(/^[a-z][a-z0-9_.-]*$/),
  message: z.string().min(1),
  retryable: z.boolean(),
})
export type AppError = z.infer<typeof AppErrorSchema>
