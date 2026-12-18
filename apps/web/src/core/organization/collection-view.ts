import type { CollectionField, Item } from '@lifeos/contracts'

/** Filtro por campo: valor exibido na tela, ou vazio para todos (ADR-064). */
export type FieldFilters = Record<string, string>

/** Ordenação: chave vazia mantém a ordem padrão; "title" ordena pelo título. */
export interface ItemSort {
  key: string
  dir: 'asc' | 'desc'
}

/** Só lista e sim/não filtram. Anexos não são comparáveis. */
export function isFilterableField(field: CollectionField): boolean {
  return field.type === 'enum' || field.type === 'boolean'
}

export function isSortableField(field: CollectionField): boolean {
  return field.type !== 'image' && field.type !== 'file'
}

function shownValue(field: CollectionField, value: unknown): string {
  if (value === null || value === undefined) return ''
  if (field.type === 'boolean') return value ? 'sim' : 'não'
  return String(value)
}

export function filterItems(
  items: Item[],
  fields: CollectionField[],
  filters: FieldFilters,
): Item[] {
  const active = fields.filter((field) => isFilterableField(field) && filters[field.key])
  if (active.length === 0) return items
  return items.filter((item) =>
    active.every((field) => shownValue(field, item.values[field.key]) === filters[field.key]),
  )
}

function isMissing(value: unknown): boolean {
  return value === null || value === undefined || value === ''
}

function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b)
  return String(a).localeCompare(String(b), 'pt-BR', { numeric: true, sensitivity: 'base' })
}

/** Vazios ficam no fim nas duas direções. A ordenação não muda a lista original. */
export function sortItems(items: Item[], sort: ItemSort): Item[] {
  if (sort.key === '') return items
  const valueOf = (item: Item): unknown =>
    sort.key === 'title' ? item.title : item.values[sort.key]
  const sign = sort.dir === 'asc' ? 1 : -1
  return [...items].sort((x, y) => {
    const a = valueOf(x)
    const b = valueOf(y)
    if (isMissing(a) || isMissing(b)) return Number(isMissing(a)) - Number(isMissing(b))
    return sign * compareValues(a, b)
  })
}
