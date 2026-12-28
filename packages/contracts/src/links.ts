import { z } from 'zod'
import { RecordBaseSchema } from './records'

/**
 * Vínculos entre registros de módulos diferentes (ADR-141), em workspaces/{id}/recordLinks. Um
 * documento por par, sem direção. O tipo é o nome da coleção: as regras conferem as duas pontas com ele.
 */

export const LINK_KINDS = ['items', 'mindMaps', 'notes', 'projects', 'tasks', 'trips'] as const
export type LinkKind = (typeof LINK_KINDS)[number]

export const LinkEndSchema = z.object({
  kind: z.enum(LINK_KINDS),
  id: z
    .string()
    .max(128)
    .regex(/^[^/]+$/),
})
export type LinkEnd = z.infer<typeof LinkEndSchema>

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
