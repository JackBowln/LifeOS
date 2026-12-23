import { describe, expect, it } from 'vitest'
import type { CollectionField, Item, ItemValues } from '@lifeos/contracts'
import { collectionStats } from './collection-stats'
import { relatedItems } from './relations'

function item(id: string, values: ItemValues, extra: Partial<Item> = {}): Item {
  return { id, title: id, state: 'active', values, photos: [], ...extra } as Item
}
const field = (key: string, type: CollectionField['type'], options: string[] = []) => ({
  key,
  label: key,
  type,
  options,
})

describe('estatísticas da coleção', () => {
  it('resume número, data, lista e sim/não, e separa os itens sem valor', () => {
    const fields = [
      field('nome', 'text'),
      field('preco', 'number'),
      field('compra', 'date'),
      field('estado', 'enum', ['novo', 'usado']),
      field('lido', 'boolean'),
      field('peso', 'number'),
    ]
    const stats = collectionStats(
      [
        item('a', { preco: 10.5, compra: '2026-03-01', estado: 'usado', lido: true }),
        item('b', { preco: 0, compra: '2025-12-31', estado: 'usado', lido: false }),
        item('c', { preco: null, compra: null, estado: null, lido: null }),
      ],
      fields,
    )
    expect(stats.map(({ field: { key }, ...rest }) => ({ key, ...rest }))).toEqual([
      { key: 'preco', missing: 1, kind: 'number', sum: 10.5, mean: 5.25, min: 0, max: 10.5 },
      { key: 'compra', missing: 1, kind: 'date', first: '2025-12-31', last: '2026-03-01' },
      {
        key: 'estado',
        missing: 1,
        kind: 'counts',
        counts: [
          { label: 'usado', count: 2 },
          { label: 'Sem valor', count: 1 },
        ],
      },
      {
        key: 'lido',
        missing: 1,
        kind: 'counts',
        counts: [
          { label: 'sim', count: 1 },
          { label: 'não', count: 1 },
          { label: 'Sem valor', count: 1 },
        ],
      },
      { key: 'peso', missing: 3, kind: 'empty' },
    ])
  })
})

describe('itens relacionados', () => {
  it('a ligação gravada em um lado aparece nos dois; lixeira não aparece', () => {
    const a = item('a', {}, { relatedIds: ['b', 'lixo', 'sumiu'] })
    const b = item('b', {})
    const trash = item('lixo', {}, { state: 'deleted' })
    const all = [a, b, trash, item('c', {})]
    expect(relatedItems(a, all).map((entry) => entry.id)).toEqual(['b'])
    expect(relatedItems(b, all).map((entry) => entry.id)).toEqual(['a'])
  })
})
