import { describe, expect, it } from 'vitest'
import type { Collection, CollectionField, Item } from '@lifeos/contracts'
import {
  canImport,
  exportItems,
  parseMarkdownTable,
  planImport,
  planTable,
  rowsToWrite,
} from './collection-io'

const NOW = '2026-12-17T10:00:00.000Z'

const FIELDS: CollectionField[] = [
  { key: 'artista', label: 'Artista', type: 'text', options: [] },
  { key: 'ano', label: 'Ano', type: 'number', options: [] },
  { key: 'estado', label: 'Estado', type: 'enum', options: ['novo', 'usado'] },
  { key: 'emprestado', label: 'Emprestado', type: 'boolean', options: [] },
]

const COLLECTION: Collection = {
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
}

function item(
  id: string,
  title: string,
  values: Item['values'],
  state: Item['state'] = 'active',
): Item {
  return {
    id,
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
    deletedAt: state === 'deleted' ? NOW : null,
  }
}

const ITEMS = [
  item('i1', 'Abbey Road', {
    artista: 'The Beatles',
    ano: 1969,
    estado: 'novo',
    emprestado: false,
  }),
  item('i2', 'Álbum, "raro"', { artista: '=CMD()', ano: 1979, estado: 'usado', emprestado: true }),
  item('i3', 'Apagado', { artista: 'x' }, 'deleted'),
]

describe('exportação', () => {
  it('CSV leva só itens ativos, com rótulos, booleanos em sim/não e proteção de fórmula', () => {
    const file = exportItems(COLLECTION, ITEMS, 'csv', NOW)
    expect(file.filename).toBe('lps-da-casa.csv')
    expect(file.content).toContain('Título,Artista,Ano,Estado,Emprestado')
    expect(file.content).toContain('Abbey Road,The Beatles,1969,novo,não')
    expect(file.content).toContain(`"Álbum, ""raro""",'=CMD(),1979,usado,sim`)
    expect(file.content).not.toContain('Apagado')
  })

  it('JSON tem manifesto, schema e valores por chave', () => {
    const file = exportItems(COLLECTION, ITEMS, 'json', NOW)
    const parsed = JSON.parse(file.content)
    expect(parsed.format).toBe('lifeos-colecao')
    expect(parsed.version).toBe(1)
    expect(parsed.collection.fields).toHaveLength(4)
    expect(parsed.items).toHaveLength(2)
    expect(parsed.items[0]).toEqual({
      title: 'Abbey Road',
      values: { artista: 'The Beatles', ano: 1969, estado: 'novo', emprestado: false },
    })
  })

  it('Markdown escapa barras verticais nas células', () => {
    const file = exportItems(COLLECTION, [item('i9', 'A | B', { artista: 'x' })], 'md', NOW)
    expect(file.content).toContain('# LPs da casa')
    expect(file.content).toContain('| A \\| B | x |  |  |')
  })
})

describe('importação', () => {
  it('round-trip CSV: exporta e importa de volta com os mesmos valores', () => {
    const exported = exportItems(COLLECTION, [ITEMS[0] as Item], 'csv', NOW)
    const plan = planImport(FIELDS, exported.content, 'csv', [])
    expect(plan.fatal).toBeNull()
    expect(canImport(plan)).toBe(true)
    expect(plan.rows[0]?.title).toBe('Abbey Road')
    expect(plan.rows[0]?.values).toEqual({
      artista: 'The Beatles',
      ano: 1969,
      estado: 'novo',
      emprestado: false,
    })
  })

  it('round-trip JSON preserva tudo', () => {
    const exported = exportItems(COLLECTION, ITEMS.slice(0, 2), 'json', NOW)
    const plan = planImport(FIELDS, exported.content, 'json', [])
    expect(plan.rows.map((row) => row.title)).toEqual(['Abbey Road', 'Álbum, "raro"'])
    expect(canImport(plan)).toBe(true)
  })

  it('round-trip Markdown lê a tabela exportada, inclusive barra escapada', () => {
    const exported = exportItems(
      COLLECTION,
      [item('i9', 'A | B', { artista: 'x', ano: 2000 })],
      'md',
      NOW,
    )
    const plan = planImport(FIELDS, exported.content, 'md', [])
    expect(plan.fatal).toBeNull()
    expect(plan.rows[0]?.title).toBe('A | B')
    expect(plan.rows[0]?.values.ano).toBe(2000)
  })

  it('aceita colunas com acento e caixa diferentes e informa as que sobram', () => {
    const csv = 'TÍTULO;artista;Extra\nDark Side;Pink Floyd;ignorado'
    const plan = planImport(FIELDS, csv, 'csv', [])
    expect(plan.rows[0]?.title).toBe('Dark Side')
    expect(plan.rows[0]?.values.artista).toBe('Pink Floyd')
    expect(plan.unmatched).toEqual(['Extra'])
  })

  it('erro por linha bloqueia tudo e aponta a linha', () => {
    const csv = 'Título;Ano;Estado\nBom;1990;novo\nRuim;abc;quebrado'
    const plan = planImport(FIELDS, csv, 'csv', [])
    expect(canImport(plan)).toBe(false)
    expect(plan.rows[1]?.line).toBe(3)
    expect(plan.rows[1]?.errors.length).toBe(2)
  })

  it('duplicado, com e sem política de ignorar', () => {
    const csv = 'Título\nAbbey Road\nNovo\nNovo'
    const plan = planImport(FIELDS, csv, 'csv', ['abbey road'])
    expect(plan.rows.map((row) => row.duplicate)).toEqual([true, false, true])
    expect(rowsToWrite(plan, 'criar')).toHaveLength(3)
    expect(rowsToWrite(plan, 'ignorar').map((row) => row.title)).toEqual(['Novo'])
  })

  it('falta de coluna Título é erro fatal', () => {
    const plan = planImport(FIELDS, 'Artista\nx', 'csv', [])
    expect(plan.fatal).toContain('Título')
    expect(canImport(plan)).toBe(false)
  })

  it('JSON inválido e tabela Markdown ausente dão motivo claro', () => {
    expect(planImport(FIELDS, '{', 'json', []).fatal).toContain('JSON')
    expect(planImport(FIELDS, 'sem tabela', 'md', []).fatal).toContain('tabela')
  })

  it('markdown: lê só a primeira tabela e ignora texto em volta', () => {
    const text = '# Título\n\nTexto\n\n| Título | Ano |\n| --- | --- |\n| Ok | 1 |\n\nFim'
    expect(parseMarkdownTable(text)).toEqual([
      ['Título', 'Ano'],
      ['Ok', '1'],
    ])
  })
})

describe('imagem e arquivo (ADR-063)', () => {
  const FOTO: CollectionField = { key: 'foto', label: 'Foto', type: 'image', options: [] }
  const CAPA = {
    id: 'a1',
    name: 'capa.png',
    contentType: 'image/png',
    size: 10,
    path: 'workspaces/ws1/attachments/a1/capa.png',
    uploadedAt: NOW,
  }

  it('exportação leva o nome do anexo, não o objeto', () => {
    const file = exportItems(
      { ...COLLECTION, fields: [FOTO] },
      [item('i1', 'Abbey Road', { foto: [CAPA] })],
      'csv',
      NOW,
    )
    expect(file.content).toContain('capa.png')
    expect(file.content).not.toContain('object')
  })

  it('importação não grava coluna de imagem: anexo nasce só do envio do arquivo', () => {
    const plan = planImport(
      [...FIELDS, FOTO],
      'Título,Artista,Foto\nAbbey Road,The Beatles,capa.png',
      'csv',
      [],
    )
    expect(plan.rows[0]?.errors).toEqual([])
    expect(plan.rows[0]?.values).not.toHaveProperty('foto')
  })
})

describe('tabela já lida (XLSX, ADR-068)', () => {
  it('planTable usa as mesmas regras do CSV: erro de linha bloqueia e duplicado é marcado', () => {
    const table = [
      ['Título', 'Estado'],
      ['Dark Side', 'usado'],
      ['Ruim', 'quebrado'],
      ['Abbey Road', 'novo'],
    ]
    const plan = planTable(FIELDS, table, ['Abbey Road'])
    expect(plan.rows).toHaveLength(3)
    expect(plan.rows[1]?.errors.length).toBeGreaterThan(0)
    expect(plan.rows[2]?.duplicate).toBe(true)
    expect(canImport(plan)).toBe(false)
  })

  it('tabela sem linhas de dados e sem coluna Título são informadas', () => {
    expect(planTable(FIELDS, [['Título']], []).fatal).toContain('linhas de dados')
    expect(planTable(FIELDS, [['Artista'], ['x']], []).fatal).toContain('Título')
  })
})
