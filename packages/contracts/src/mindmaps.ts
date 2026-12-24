import { z } from 'zod'
import { UtcInstantSchema } from './primitives'
import { RecordBaseSchema } from './records'

/**
 * Mapas mentais (ADR-128). Ideias e ligações ficam dentro do próprio mapa, no espaço ativo: cada
 * gravação é um mapa inteiro e coerente, nunca uma ligação sem ideia.
 */

export const MIND_MAP_TITLE_MAX = 120
export const MIND_MAP_TEXT_MAX = 200
export const MIND_MAP_NODES_MAX = 200
export const MIND_MAP_EDGES_MAX = 400
export const MIND_MAP_POSITION_MAX = 100_000

const PositionSchema = z.number().int().min(-MIND_MAP_POSITION_MAX).max(MIND_MAP_POSITION_MAX)

export const MindMapNodeSchema = z.object({
  id: z.string().min(1).max(64),
  text: z
    .string()
    .trim()
    .min(1, 'Escreva a ideia')
    .max(MIND_MAP_TEXT_MAX, `Use até ${MIND_MAP_TEXT_MAX} caracteres na ideia`),
  x: PositionSchema,
  y: PositionSchema,
})
export type MindMapNode = z.infer<typeof MindMapNodeSchema>

/** Ligação sem direção: `from` e `to` só dizem de que lado a linha sai. */
export const MindMapEdgeSchema = z.object({ from: z.string().min(1), to: z.string().min(1) })
export type MindMapEdge = z.infer<typeof MindMapEdgeSchema>

const mapFields = {
  title: z
    .string()
    .trim()
    .min(1, 'Informe o nome do mapa')
    .max(MIND_MAP_TITLE_MAX, `Use até ${MIND_MAP_TITLE_MAX} caracteres no nome`),
  nodes: z
    .array(MindMapNodeSchema)
    .max(MIND_MAP_NODES_MAX, `Um mapa tem até ${MIND_MAP_NODES_MAX} ideias`),
  edges: z
    .array(MindMapEdgeSchema)
    .max(MIND_MAP_EDGES_MAX, `Um mapa tem até ${MIND_MAP_EDGES_MAX} ligações`),
}

/** Ideias com id único; ligações entre ideias diferentes que existem, uma por par. */
function isCoherent({ nodes, edges }: { nodes: MindMapNode[]; edges: MindMapEdge[] }): boolean {
  const ids = new Set(nodes.map((node) => node.id))
  const pairs = new Set(edges.map(({ from, to }) => JSON.stringify([from, to].sort())))
  return (
    ids.size === nodes.length &&
    pairs.size === edges.length &&
    edges.every(({ from, to }) => from !== to && ids.has(from) && ids.has(to))
  )
}

export const MindMapDraftSchema = z.object(mapFields).refine(isCoherent, 'Ligação inválida')
export type MindMapDraft = z.infer<typeof MindMapDraftSchema>

export const MindMapSchema = RecordBaseSchema.extend({
  ...mapFields,
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
}).refine(isCoherent, 'Ligação inválida')
export type MindMap = z.infer<typeof MindMapSchema>
