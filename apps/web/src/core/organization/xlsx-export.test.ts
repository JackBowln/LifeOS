import { describe, expect, it } from 'vitest'
import type { Collection, CollectionField, Item } from '@lifeos/contracts'
import { exportXlsx, xlsxParts } from './xlsx-export'
import { readXlsxTable } from './xlsx-import'

const NOW = '2026-12-19T10:00:00.000Z'
const FIELDS: CollectionField[] = [
  { key: 'ano', label: 'Ano', type: 'number', options: [] },
  { key: 'nota', label: 'Nota', type: 'text', options: [] },
]
const COLLECTION = {
  id: 'c1',
  workspaceId: 'ws1',
  state: 'active',
  createdBy: 'u1',
  updatedBy: 'u1',
  createdAt: NOW,
  updatedAt: NOW,
  version: 0,
  schemaVersion: 1,
  name: 'LPs da casa',
  description: '',
  fields: FIELDS,
  searchKey: '',
  deletedAt: null,
} as Collection

function item(title: string, values: Item['values'], state: Item['state'] = 'active'): Item {
  return {
    id: title,
    workspaceId: 'ws1',
    collectionId: 'c1',
    state,
    createdBy: 'u1',
    updatedBy: 'u1',
    createdAt: NOW,
    updatedAt: NOW,
    version: 0,
    schemaVersion: 1,
    title,
    values,
    searchKey: '',
    photos: [],
    deletedAt: null,
  } as Item
}

describe('exportação XLSX (ADR-072)', () => {
  it('ida e volta pelo leitor do projeto devolve o mesmo conteúdo, sem itens lixeira', async () => {
    const items = [
      item('Abbey Road & <Co> "ed."', { ano: 1969, nota: 'ótimo' }),
      item('Sem nota', { ano: null, nota: null }),
      item('Apagado', { ano: 1, nota: 'x' }, 'deleted'),
    ]
    const file = await exportXlsx(COLLECTION, items)
    expect(file.filename).toBe('lps-da-casa.xlsx')
    const readable = new File([file.content], file.filename)
    expect(await readXlsxTable(readable)).toEqual([
      ['Título', 'Ano', 'Nota'],
      ['Abbey Road & <Co> "ed."', '1969', 'ótimo'],
      ['Sem nota', '', ''],
    ])
  })

  it('o escritor tira caracteres inválidos do XML', () => {
    const sheet = xlsxParts([['a\u0001b']])['xl/worksheets/sheet1.xml']
    expect(sheet).toContain('>ab<')
    expect(sheet).not.toContain('\u0001')
  })

  it('fórmula vira texto, como no CSV', async () => {
    const file = await exportXlsx(COLLECTION, [item('=1+1', { ano: null, nota: null })])
    const rows = await readXlsxTable(new File([file.content], file.filename))
    expect(rows[1]?.[0]).toBe("'=1+1")
  })
})
