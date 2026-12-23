import type { Item } from '@lifeos/contracts'

/** Relacionamentos entre itens do mesmo espaço (ADR-115). A ligação vale nos dois sentidos. */

export function isRelated(a: Item, b: Item): boolean {
  return Boolean(a.relatedIds?.includes(b.id) || b.relatedIds?.includes(a.id))
}

/** Itens ativos ligados a este, por título. Na lixeira ou apagado não aparece. */
export function relatedItems(item: Item, all: Item[]): Item[] {
  return all
    .filter((other) => other.id !== item.id && other.state === 'active' && isRelated(item, other))
    .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'))
}
