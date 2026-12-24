import {
  MIND_MAP_POSITION_MAX,
  type MindMap,
  type MindMapEdge,
  type MindMapNode,
} from '@lifeos/contracts'

/** Mapas mentais (ADR-128). Funções puras: cada mudança devolve um conteúdo novo, e o antigo é o desfazer. */

export type MapContent = Pick<MindMap, 'title' | 'nodes' | 'edges'>

const COLUMN = 240
const ROW = 80

const joins = (edge: MindMapEdge, a: string, b: string): boolean =>
  (edge.from === a && edge.to === b) || (edge.from === b && edge.to === a)

export function neighboursOf(map: MapContent, id: string): MindMapNode[] {
  return map.nodes.filter((node) => map.edges.some((edge) => joins(edge, id, node.id)))
}

/** Primeiro lugar livre: ao lado da ideia de origem, ou à esquerda, para uma ideia solta. */
function freeSpot(nodes: readonly MindMapNode[], origin?: MindMapNode): { x: number; y: number } {
  const x = origin ? origin.x + COLUMN : 0
  let y = origin ? origin.y : 0
  while (nodes.some((node) => Math.abs(node.x - x) < COLUMN && Math.abs(node.y - y) < ROW)) y += ROW
  return { x, y }
}

export function addNode(
  map: MapContent,
  node: Pick<MindMapNode, 'id' | 'text'>,
  linkedTo: string | null = null,
): MapContent {
  const origin = map.nodes.find((item) => item.id === linkedTo)
  return {
    ...map,
    nodes: [...map.nodes, { ...node, ...freeSpot(map.nodes, origin) }],
    edges: origin ? [...map.edges, { from: origin.id, to: node.id }] : map.edges,
  }
}

export function changeNode(
  map: MapContent,
  id: string,
  change: Partial<Pick<MindMapNode, 'text' | 'x' | 'y'>>,
): MapContent {
  return {
    ...map,
    nodes: map.nodes.map((node) => (node.id === id ? { ...node, ...change } : node)),
  }
}

/** Posição vinda da tela, em pixels quebrados: arredonda e mantém dentro do limite do contrato. */
export function toPosition(value: number): number {
  return Math.round(Math.min(MIND_MAP_POSITION_MAX, Math.max(-MIND_MAP_POSITION_MAX, value)))
}

export function removeNode(map: MapContent, id: string): MapContent {
  return {
    ...map,
    nodes: map.nodes.filter((node) => node.id !== id),
    edges: map.edges.filter((edge) => edge.from !== id && edge.to !== id),
  }
}

/** Ligar a si mesma ou repetir uma ligação não muda nada. */
export function connect(map: MapContent, from: string, to: string): MapContent {
  if (from === to || map.edges.some((edge) => joins(edge, from, to))) return map
  return { ...map, edges: [...map.edges, { from, to }] }
}

export function disconnect(map: MapContent, a: string, b: string): MapContent {
  return { ...map, edges: map.edges.filter((edge) => !joins(edge, a, b)) }
}
