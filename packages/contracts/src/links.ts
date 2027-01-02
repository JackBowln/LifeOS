import { z } from 'zod'
import { PersonalRecordBaseSchema } from './organization'
import { RecordBaseSchema } from './records'
import { WorkspaceIdSchema } from './spaces'

/**
 * Vínculos entre registros de módulos diferentes (ADR-141), em workspaces/{id}/recordLinks. Um
 * documento por par, sem direção. O tipo é o nome da coleção: as regras conferem as duas pontas com ele.
 */

export const LINK_KINDS = ['items', 'mindMaps', 'notes', 'projects', 'tasks', 'trips'] as const
export type LinkKind = (typeof LINK_KINDS)[number]

const LinkIdSchema = z
  .string()
  .max(128)
  .regex(/^[^/]+$/)

export const LinkEndSchema = z.object({ kind: z.enum(LINK_KINDS), id: LinkIdSchema })
/** Ponta de um vínculo do espaço, ou um documento da própria pessoa. */
export interface LinkEnd {
  kind: LinkKind | 'documents'
  id: string
}

/** As pontas em ordem de tipo e o id que resulta delas: o mesmo par nunca vira dois documentos. */
export function linkPair(one: LinkEnd, other: LinkEnd): { id: string; a: LinkEnd; b: LinkEnd } {
  const [a, b] = one.kind < other.kind ? [one, other] : [other, one]
  return { id: `${a.kind}_${a.id}__${b.kind}_${b.id}`, a, b }
}

export const RecordLinkSchema = RecordBaseSchema.extend({
  a: LinkEndSchema,
  b: LinkEndSchema,
}).refine(({ a, b }) => a.kind < b.kind, 'Vínculo inválido')
export type RecordLink = z.infer<typeof RecordLinkSchema>

/**
 * Vínculo de um documento pessoal com um registro de um espaço (ADR-178), em users/{uid}/documentLinks.
 * Fica na conta do dono: no espaço, revelaria aos outros membros que o documento existe.
 */
export const DocumentLinkSchema = PersonalRecordBaseSchema.extend({
  workspaceId: WorkspaceIdSchema,
  a: z.object({ kind: z.literal('documents'), id: LinkIdSchema }),
  b: LinkEndSchema,
})
export type DocumentLink = z.infer<typeof DocumentLinkSchema>
