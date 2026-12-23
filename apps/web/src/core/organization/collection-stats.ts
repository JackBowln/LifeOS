import type { CollectionField, Item } from '@lifeos/contracts'
import { groupItems, isGroupableField } from './collection-view'

/** Resumo de um campo. Itens sem valor ficam fora das contas e são contados em `missing`. */
export type FieldStats = { field: CollectionField; missing: number } & (
  | { kind: 'number'; sum: number; mean: number; min: number; max: number }
  | { kind: 'date'; first: string; last: string }
  | { kind: 'counts'; counts: { label: string; count: number }[] }
  | { kind: 'empty' }
)

/** Estatísticas dos campos de número, data, lista e sim/não, na ordem da coleção. */
export function collectionStats(items: Item[], fields: CollectionField[]): FieldStats[] {
  return fields.flatMap((field): FieldStats[] => {
    const grouped = isGroupableField(field)
    if (!grouped && field.type !== 'number' && field.type !== 'date') return []
    const values = items
      .map((item) => item.values[field.key])
      .filter((value) => value !== null && value !== undefined && value !== '')
    const base = { field, missing: items.length - values.length }
    if (values.length === 0) return [{ ...base, kind: 'empty' }]
    if (grouped) {
      const counts = groupItems(items, [field], field.key).map((group) => ({
        label: group.label,
        count: group.items.length,
      }))
      return [{ ...base, kind: 'counts', counts }]
    }
    if (field.type === 'date') {
      const dates = values.map(String).sort()
      return [{ ...base, kind: 'date', first: dates[0]!, last: dates.at(-1)! }]
    }
    const numbers = values.map(Number)
    const sum = numbers.reduce((total, value) => total + value, 0)
    return [
      {
        ...base,
        kind: 'number',
        sum,
        mean: sum / numbers.length,
        min: Math.min(...numbers),
        max: Math.max(...numbers),
      },
    ]
  })
}
