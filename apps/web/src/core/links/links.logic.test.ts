import { describe, expect, it } from 'vitest'
import { linkPair, searchKeyOf, type LinkEnd, type RecordLink } from '@lifeos/contracts'
import {
  linkCandidates,
  linkTargets,
  linkedTargets,
  otherEnds,
  type LinkSource,
} from './links.logic'

const record = (id: string, title: string, extra: object = {}) => ({
  id,
  title,
  state: 'active',
  searchKey: searchKeyOf(title),
  ...extra,
})
const source = {
  tasks: [record('t1', 'Comprar passagem'), record('t2', 'Antiga', { state: 'deleted' })],
  projects: [record('p1', 'Férias')],
  notes: [record('n1', 'Passeios')],
  items: [
    record('i1', 'Mala', { collectionId: null }),
    record('i2', 'Mala velha', { collectionId: 'c1' }),
  ],
  collections: [{ id: 'c1', state: 'deleted' }],
  trips: [record('v1', 'Porto')],
  mindMaps: [record('m1', 'Ideias')],
  documents: [record('d1', 'Seguro')],
} as unknown as LinkSource
const targets = linkTargets(source)
const task: LinkEnd = { kind: 'tasks', id: 't1' }
const note: LinkEnd = { kind: 'notes', id: 'n1' }
const link = (one: LinkEnd, other: LinkEnd) => linkPair(one, other) as unknown as RecordLink

describe('vínculos entre módulos', () => {
  it('só oferece registros ativos que têm onde abrir', () => {
    expect(targets.map(({ id }) => id)).toEqual(['t1', 'p1', 'n1', 'i1', 'v1', 'm1', 'd1'])
    expect(targets.find(({ id }) => id === 'v1')?.to).toEqual({
      path: '/viagens',
      query: { viagem: 'v1' },
    })
  })

  it('mostra o vínculo nas duas pontas', () => {
    const links = [link(note, task)]
    expect(otherEnds(task, links)).toEqual([note])
    expect(otherEnds(note, links)).toEqual([task])
    expect(otherEnds({ kind: 'trips', id: 't1' }, links)).toEqual([])
  })

  it('não mostra a ponta que está na lixeira', () => {
    const ends = otherEnds(note, [link(note, { kind: 'tasks', id: 't2' }), link(note, task)])
    expect(ends).toHaveLength(2)
    expect(linkedTargets(ends, targets).map(({ id }) => id)).toEqual(['t1'])
  })

  it('a busca deixa de fora o mesmo módulo e o que já está vinculado', () => {
    const found = (ends: LinkEnd[], query: string) =>
      linkCandidates(note, ends, targets, query).map(({ id }) => id)
    expect(found([], 'pass')).toEqual(['t1'])
    expect(found([task], 'pass')).toEqual([])
    expect(found([], 'ferias')).toEqual(['p1'])
    expect(found([], '  ')).toEqual([])
    expect(found([], 'seguro')).toEqual(['d1'])
  })
})
