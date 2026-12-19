import { describe, expect, it } from 'vitest'
import type { CollectionField, Item } from '@lifeos/contracts'
import { filterItems, groupItems, sortItems, takeGroups } from './collection-view'

const FIELDS: CollectionField[] = [
  { key: 'ano', label: 'Ano', type: 'number', options: [] },
  { key: 'estado', label: 'Estado', type: 'enum', options: ['novo', 'usado'] },
  { key: 'emprestado', label: 'Emprestado', type: 'boolean', options: [] },
]

function item(title: string, values: Item['values']): Item {
  return {
    id: title,
    workspaceId: 'ws1',
    collectionId: 'c1',
    state: 'active',
    createdBy: 'u1',
    updatedBy: 'u1',
    createdAt: '2026-12-18T10:00:00.000Z',
    updatedAt: '2026-12-18T10:00:00.000Z',
    version: 0,
    schemaVersion: 1,
    title,
    values,
    searchKey: '',
    photos: [],
    deletedAt: null,
  }
}

const ITEMS = [
  item('Abbey Road', { ano: 1969, estado: 'novo', emprestado: true }),
  item('Kind of Blue', { ano: 1959, estado: 'usado', emprestado: false }),
  item('Dark Side', { ano: 1973, estado: 'novo', emprestado: null }),
  item('Sem ano', { ano: null, estado: 'usado', emprestado: true }),
]
const titles = (list: Item[]): string[] => list.map((entry) => entry.title)

describe('filtros por campo', () => {
  it('sem filtro devolve a mesma lista', () => {
    expect(filterItems(ITEMS, FIELDS, {})).toBe(ITEMS)
    expect(filterItems(ITEMS, FIELDS, { estado: '' })).toBe(ITEMS)
  })

  it('lista e sim/não filtram, e vazio não casa com filtro ativo', () => {
    expect(titles(filterItems(ITEMS, FIELDS, { estado: 'novo' }))).toEqual([
      'Abbey Road',
      'Dark Side',
    ])
    expect(titles(filterItems(ITEMS, FIELDS, { emprestado: 'sim' }))).toEqual([
      'Abbey Road',
      'Sem ano',
    ])
    expect(titles(filterItems(ITEMS, FIELDS, { emprestado: 'não' }))).toEqual(['Kind of Blue'])
  })

  it('filtros de campos diferentes se combinam', () => {
    expect(titles(filterItems(ITEMS, FIELDS, { estado: 'usado', emprestado: 'sim' }))).toEqual([
      'Sem ano',
    ])
  })
})

describe('ordenação', () => {
  it('ordem padrão mantém a lista', () => {
    expect(sortItems(ITEMS, { key: '', dir: 'asc' })).toBe(ITEMS)
  })

  it('número cresce e decresce, com vazio sempre no fim', () => {
    expect(titles(sortItems(ITEMS, { key: 'ano', dir: 'asc' }))).toEqual([
      'Kind of Blue',
      'Abbey Road',
      'Dark Side',
      'Sem ano',
    ])
    expect(titles(sortItems(ITEMS, { key: 'ano', dir: 'desc' }))).toEqual([
      'Dark Side',
      'Abbey Road',
      'Kind of Blue',
      'Sem ano',
    ])
  })

  it('título respeita acento e número, e não altera o original', () => {
    const names = [item('Item 10', {}), item('Álbum', {}), item('Item 2', {}), item('Abacate', {})]
    expect(titles(sortItems(names, { key: 'title', dir: 'asc' }))).toEqual([
      'Abacate',
      'Álbum',
      'Item 2',
      'Item 10',
    ])
    expect(titles(names)).toEqual(['Item 10', 'Álbum', 'Item 2', 'Abacate'])
  })
})

describe('agrupamento', () => {
  it('sem campo válido, um grupo sem rótulo', () => {
    expect(groupItems(ITEMS, FIELDS, '')).toEqual([{ label: '', items: ITEMS }])
    expect(groupItems(ITEMS, FIELDS, 'ano')).toEqual([{ label: '', items: ITEMS }])
  })

  it('lista segue a ordem das opções, pula grupos vazios e põe sem valor no fim', () => {
    const groups = groupItems(ITEMS, FIELDS, 'estado')
    expect(groups.map((group) => group.label)).toEqual(['novo', 'usado'])
    expect(titles(groups[0]?.items ?? [])).toEqual(['Abbey Road', 'Dark Side'])
    const withEmpty = groupItems([...ITEMS, item('Sem estado', { estado: null })], FIELDS, 'estado')
    expect(withEmpty.map((group) => group.label)).toEqual(['novo', 'usado', 'Sem valor'])
  })

  it('sim/não agrupa em sim e não, com sem valor no fim', () => {
    const groups = groupItems(ITEMS, FIELDS, 'emprestado')
    expect(groups.map((group) => group.label)).toEqual(['sim', 'não', 'Sem valor'])
    expect(titles(groups[2]?.items ?? [])).toEqual(['Dark Side'])
  })
})

describe('filtros de texto, número e data (ADR-069)', () => {
  const FIELDS_ALL: CollectionField[] = [
    { key: 'autor', label: 'Autor', type: 'text', options: [] },
    { key: 'ano', label: 'Ano', type: 'number', options: [] },
    { key: 'lido', label: 'Lido em', type: 'date', options: [] },
  ]
  const BOOKS = [
    item('A', { autor: 'Clássico Ação', ano: 1969, lido: '2026-01-10' }),
    item('B', { autor: 'Outro', ano: 1959, lido: '2026-03-01' }),
    item('C', { autor: null, ano: null, lido: null }),
  ]

  it('texto contém, sem caixa e sem acento', () => {
    expect(titles(filterItems(BOOKS, FIELDS_ALL, { autor: 'classico ACAO' }))).toEqual(['A'])
  })

  it('número: só mínimo, só máximo e faixa; vazio fica de fora', () => {
    expect(titles(filterItems(BOOKS, FIELDS_ALL, { ano: '1960' }))).toEqual(['A'])
    expect(titles(filterItems(BOOKS, FIELDS_ALL, { 'ano|max': '1960' }))).toEqual(['B'])
    expect(titles(filterItems(BOOKS, FIELDS_ALL, { ano: '1959', 'ano|max': '1969' }))).toEqual([
      'A',
      'B',
    ])
  })

  it('data: faixa inclusiva e vazio fica de fora', () => {
    expect(
      titles(filterItems(BOOKS, FIELDS_ALL, { lido: '2026-02-01', 'lido|max': '2026-03-01' })),
    ).toEqual(['B'])
    expect(titles(filterItems(BOOKS, FIELDS_ALL, { 'lido|max': '2026-02-01' }))).toEqual(['A'])
  })

  it('zero é um mínimo válido', () => {
    expect(titles(filterItems(BOOKS, FIELDS_ALL, { ano: '0' }))).toEqual(['A', 'B'])
  })

  it('agrupamento só usa lista e sim/não', () => {
    expect(groupItems(BOOKS, FIELDS_ALL, 'ano')).toEqual([{ label: '', items: BOOKS }])
  })
})

describe('paginação da lista (ADR-076)', () => {
  it('corta na ordem dos grupos e mantém o total real de cada um', () => {
    const groups = [
      { label: 'a', items: [{ id: '1' }, { id: '2' }] as Item[] },
      { label: 'b', items: [{ id: '3' }] as Item[] },
    ]
    const cut = takeGroups(groups, 2)
    expect(cut.map((group) => group.items.map((item) => item.id))).toEqual([['1', '2'], []])
    expect(cut.map((group) => group.total)).toEqual([2, 1])
    expect(takeGroups(groups, 10)[1]?.items.map((item) => item.id)).toEqual(['3'])
  })
})
