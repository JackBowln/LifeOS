import { searchKeyOf, type CollectionField, type Item } from '@lifeos/contracts'
import { matchesSearch } from './organization.logic'

/**
 * Filtro por campo (ADR-064, ADR-069). Lista e sim/não: valor exato. Texto, link e código: trecho
 * que a busca reconhece. Número e data: mínimo na chave do campo e máximo em `key + MAX_SUFFIX`.
 */
export type FieldFilters = Record<string, string>
export const MAX_SUFFIX = '|max'

/** Ordenação: chave vazia mantém a ordem padrão; "title" ordena pelo título. */
export interface ItemSort {
  key: string
  dir: 'asc' | 'desc'
}

/** Anexos não são comparáveis. Os outros tipos filtram. */
export function isFilterableField(field: CollectionField): boolean {
  return field.type !== 'image' && field.type !== 'file'
}

/** Agrupar e contar só faz sentido para lista e sim/não. */
export function isGroupableField(field: CollectionField): boolean {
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

function isMissing(value: unknown): boolean {
  return value === null || value === undefined || value === ''
}

/** Número e data viram número para comparar. Data civil AAAA-MM-DD ordena como texto e como tempo. */
const ordinal = (field: CollectionField, value: unknown): number =>
  field.type === 'number' ? Number(value) : Date.parse(String(value))

function matchesFilter(field: CollectionField, value: unknown, filters: FieldFilters): boolean {
  const from = String(filters[field.key] ?? '')
  const to = String(filters[field.key + MAX_SUFFIX] ?? '')
  if (field.type === 'number' || field.type === 'date') {
    if (isMissing(value)) return false
    const v = ordinal(field, value)
    return (from === '' || v >= ordinal(field, from)) && (to === '' || v <= ordinal(field, to))
  }
  if (field.type === 'text' || field.type === 'url' || field.type === 'barcode') {
    return matchesSearch(searchKeyOf(isMissing(value) ? '' : String(value)), from)
  }
  return shownValue(field, value) === from
}

export function filterItems(
  items: Item[],
  fields: CollectionField[],
  filters: FieldFilters,
): Item[] {
  const active = fields.filter(
    (field) =>
      isFilterableField(field) &&
      (String(filters[field.key] ?? '') !== '' ||
        String(filters[field.key + MAX_SUFFIX] ?? '') !== ''),
  )
  if (active.length === 0) return items
  return items.filter((item) =>
    active.every((field) => matchesFilter(field, item.values[field.key], filters)),
  )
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

export const NO_VALUE_LABEL = 'Sem valor'

export interface ItemGroup {
  label: string
  items: Item[]
}

/**
 * Agrupa por um campo de lista ou sim/não, na ordem das opções. Grupos vazios somem; "Sem valor"
 * vem por último. Sem campo válido, devolve um único grupo sem rótulo.
 */
/**
 * Mostra no máximo `limit` itens, na ordem dos grupos. `total` é o tamanho real do grupo, para o
 * rótulo não mentir quando a lista está cortada (ADR-076).
 */
export function takeGroups(groups: ItemGroup[], limit: number): (ItemGroup & { total: number })[] {
  let left = limit
  return groups.map((group) => {
    const items = group.items.slice(0, Math.max(0, left))
    left -= items.length
    return { ...group, items, total: group.items.length }
  })
}

export function groupItems(
  items: Item[],
  fields: CollectionField[],
  groupKey: string,
): ItemGroup[] {
  const field = fields.find((entry) => entry.key === groupKey && isGroupableField(entry))
  if (!field) return [{ label: '', items }]
  const labels = field.type === 'boolean' ? ['sim', 'não'] : field.options
  const buckets = new Map<string, Item[]>([...labels, NO_VALUE_LABEL].map((label) => [label, []]))
  for (const item of items) {
    const label = shownValue(field, item.values[field.key])
    const bucket = buckets.get(label === '' || !buckets.has(label) ? NO_VALUE_LABEL : label)
    bucket?.push(item)
  }
  return [...buckets]
    .filter(([, list]) => list.length > 0)
    .map(([label, list]) => ({ label, items: list }))
}
