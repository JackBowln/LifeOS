import { describe, expect, it } from 'vitest'
import type { Attachment, Collection, Item } from '@lifeos/contracts'
import { findDuplicates, suggestDestination } from './capture.logic'

const EAN = '9780306406157'
const collection = (id: string, name: string, withCode = false, state = 'active') =>
  ({
    id,
    name,
    state,
    fields: withCode ? [{ key: 'ean', label: 'EAN', type: 'barcode' }] : [],
  }) as unknown as Collection
const photo = (imageHash?: string) => ({ id: 'f', name: 'f.png', imageHash }) as Attachment
const item = (id: string, extra: Partial<Item> = {}) =>
  ({
    id,
    title: id,
    state: 'active',
    collectionId: 'livros',
    values: {},
    photos: [],
    ...extra,
  }) as Item

const collections = [collection('livros', 'Livros', true), collection('discos', 'Discos')]
const ids = (input: Parameters<typeof findDuplicates>[0], items: Item[]) =>
  findDuplicates(input, items, collections).map((entry) => `${entry.reason}:${entry.item.id}`)

describe('findDuplicates', () => {
  it('acha o mesmo código, com ou sem hífens', () => {
    const items = [
      item('a', { values: { ean: EAN } }),
      item('b', { values: { ean: '4006381333931' } }),
    ]
    expect(ids({ code: '978-0-306-40615-7', hashes: [] }, items)).toEqual(['code:a'])
  })

  it('UPC-A e o EAN-13 com zero na frente são o mesmo código', () => {
    const items = [item('a', { values: { ean: '036000291452' } })]
    expect(ids({ code: '0036000291452', hashes: [] }, items)).toEqual(['code:a'])
  })

  it('código inválido ou vazio não casa com item sem código', () => {
    expect(ids({ code: '', hashes: [] }, [item('a')])).toEqual([])
    expect(ids({ code: '123', hashes: [] }, [item('a', { values: { ean: '123' } })])).toEqual([])
  })

  it('acha foto parecida no item e nos campos, e não a diferente', () => {
    const items = [
      item('perto', { photos: [photo('00000000000000ff')] }),
      item('campo', { values: { capa: [photo('0000000000000000')] } }),
      item('longe', { photos: [photo('00000000000001ff')] }),
      item('antiga', { photos: [photo()] }),
    ]
    expect(ids({ code: '', hashes: ['0000000000000000'] }, items)).toEqual([
      'image:perto',
      'image:campo',
    ])
  })

  it('ignora a lixeira e o próprio item', () => {
    const items = [
      item('lixo', { state: 'deleted', values: { ean: EAN } }),
      item('eu', { values: { ean: EAN } }),
    ]
    expect(ids({ code: EAN, hashes: [], exceptId: 'eu' }, items)).toEqual([])
  })
})

describe('suggestDestination', () => {
  const suggest = (
    input: Partial<Parameters<typeof suggestDestination>[0]>,
    items: Item[] = [],
    list = collections,
  ) =>
    suggestDestination({ title: '', code: '', duplicates: [], ...input }, items, list)?.collection
      .id

  it('sem sinal não sugere nada', () => {
    expect(suggest({ title: 'Caneca azul' }, [item('Duna')])).toBeUndefined()
  })

  it('segue o item parecido antes do título', () => {
    const duplicates = [{ item: item('a', { collectionId: 'discos' }), reason: 'image' as const }]
    expect(suggest({ title: 'Livro', duplicates })).toBe('discos')
  })

  it('reconhece o nome da coleção no título, no singular', () => {
    expect(suggest({ title: 'Livro de receitas' })).toBe('livros')
  })

  it('com código, usa a única coleção que tem esse campo', () => {
    expect(suggest({ code: EAN })).toBe('livros')
    expect(
      suggest({ code: EAN }, [], [...collections, collection('jogos', 'Jogos', true)]),
    ).toBeUndefined()
  })

  it('usa palavras em comum com itens, e empate não vira sugestão', () => {
    const jazz = item('a', { title: 'Miles Davis ao vivo', collectionId: 'discos' })
    expect(suggest({ title: 'Davis em Paris' }, [jazz])).toBe('discos')
    expect(
      suggest({ title: 'Davis em Paris' }, [jazz, item('b', { title: 'Angela Davis' })]),
    ).toBeUndefined()
  })

  it('não sugere coleção da lixeira', () => {
    expect(
      suggest({ title: 'Livro' }, [], [collection('livros', 'Livros', false, 'deleted')]),
    ).toBeUndefined()
  })
})
