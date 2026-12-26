import { describe, expect, it } from 'vitest'
import {
  itemSearchKey,
  searchKeyOf,
  type Attachment,
  type Collection,
  type Document,
  type Item,
  type Note,
  type Task,
} from '@lifeos/contracts'
import { PER_FILTER, PER_KIND, searchContent, type ContentSource } from './content-search'

const at = '2026-12-20T10:00:00.000Z'
const base = { state: 'active', updatedAt: at }
const mine = { ...base, workspaceId: 'casa' }
const note = (id: string, title: string, body = '', extra = {}) =>
  ({
    ...mine,
    id,
    title,
    body,
    tags: [],
    searchKey: searchKeyOf(title, body),
    ...extra,
  }) as unknown as Note
const task = (id: string, title: string, extra = {}) =>
  ({
    ...mine,
    id,
    title,
    status: 'todo',
    cover: null,
    searchKey: searchKeyOf(title),
    ...extra,
  }) as unknown as Task
const file = (id: string, name: string) => ({ id, name }) as Attachment
const item = (id: string, title: string, extra: Partial<Item> = {}) =>
  ({
    ...mine,
    id,
    title,
    collectionId: 'c1',
    values: {},
    photos: [],
    searchKey: itemSearchKey(title, extra.values ?? {}),
    ...extra,
  }) as unknown as Item
const document = (id: string, title: string, ownerId = 'ana') =>
  ({
    ...base,
    id,
    title,
    ownerId,
    holder: '',
    searchKey: searchKeyOf(title),
  }) as unknown as Document
const collections = [
  { ...mine, id: 'c1', name: 'Livros' },
  { ...mine, id: 'c2', name: 'Antiga', state: 'deleted' },
] as unknown as Collection[]

const access = { workspaceId: 'casa', uid: 'ana' }
const source = (parts: Partial<ContentSource>): ContentSource => ({
  notes: [],
  tasks: [],
  documents: [],
  items: [],
  collections,
  ...parts,
})
const ids = (
  parts: Partial<ContentSource>,
  query: string,
  filter: Parameters<typeof searchContent>[3] = 'all',
) =>
  searchContent(source(parts), access, query, filter).results.map(
    (entry) => `${entry.kind}:${entry.id}`,
  )

describe('searchContent', () => {
  const all = {
    notes: [note('n', 'Café da manhã')],
    tasks: [task('t', 'Comprar café')],
    documents: [document('d', 'Garantia da máquina de café')],
    items: [item('i', 'Café: história', { values: { capa: [file('f', 'cafe.png')] } })],
  }

  it('acha os cinco tipos, sem diferenciar acentos', () => {
    expect(ids(all, 'cafe')).toEqual(['note:n', 'task:t', 'file:f', 'document:d', 'item:i'])
  })

  it('o filtro deixa só um tipo', () => {
    expect(ids(all, 'cafe', 'file')).toEqual(['file:f'])
  })

  it('não mostra outro espaço, outra conta nem a lixeira', () => {
    expect(
      ids(
        {
          notes: [
            note('n1', 'x', '', { workspaceId: 'outro' }),
            note('n2', 'x', '', { state: 'deleted' }),
          ],
          tasks: [task('t1', 'x', { workspaceId: 'outro', cover: file('f1', 'x') })],
          documents: [document('d1', 'x', 'bruno')],
          items: [
            item('i1', 'x', { workspaceId: 'outro', photos: [file('f2', 'x')] }),
            item('i2', 'x', { collectionId: 'c2', photos: [file('f3', 'x')] }),
          ],
        },
        'x',
      ),
    ).toEqual([])
  })

  it('sem espaço nem conta não mostra nada', () => {
    const { total } = searchContent(source(all), { workspaceId: null, uid: null }, 'cafe', 'all')
    expect(total).toBe(0)
  })

  it('arquivo abre o registro que o guarda: item ou tarefa', () => {
    const { results } = searchContent(
      source({
        items: [item('i', 'Disco', { collectionId: null, photos: [file('f1', 'capa.png')] })],
        tasks: [task('t', 'Festa', { cover: file('f2', 'capa.jpg') })],
      }),
      access,
      'capa',
      'file',
    )
    expect(results.map((entry) => [entry.detail, entry.to])).toEqual([
      ['Disco', { path: '/colecoes', query: { colecao: 'sem-colecao', item: 'i' } }],
      ['Festa', { path: '/tarefas', query: { tarefa: 't' } }],
    ])
  })

  it('o termo no nome vem antes do termo no texto', () => {
    const notes = [
      note('texto', 'Lista', 'café', { updatedAt: '2026-12-21T10:00:00.000Z' }),
      note('nome', 'Café'),
    ]
    expect(ids({ notes }, 'café')).toEqual(['note:nome', 'note:texto'])
  })

  it('limita a lista e conta o que ficou de fora', () => {
    const tasks = Array.from({ length: 60 }, (_, index) => task(`t${index}`, 'Tarefa'))
    const run = (filter: 'all' | 'task') =>
      searchContent(source({ tasks }), access, 'tarefa', filter)
    expect([run('all').results.length, run('all').total]).toEqual([PER_KIND, 60])
    expect(run('task').results).toHaveLength(PER_FILTER)
  })
})
