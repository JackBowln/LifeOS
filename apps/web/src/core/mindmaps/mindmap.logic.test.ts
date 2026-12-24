import { describe, expect, it } from 'vitest'
import { MindMapDraftSchema } from '@lifeos/contracts'
import {
  addNode,
  changeNode,
  connect,
  disconnect,
  neighboursOf,
  removeNode,
  toPosition,
  type MapContent,
} from './mindmap.logic'

const empty: MapContent = { title: 'Mapa', nodes: [], edges: [] }
const add = (map: MapContent, id: string, to: string | null = null) =>
  addNode(map, { id, text: id }, to)
const family = add(add(add(empty, 'a'), 'b', 'a'), 'c', 'a')
const ids = (map: MapContent, id: string) => neighboursOf(map, id).map((node) => node.id)

describe('mapa mental (LIFE-40)', () => {
  it('ideia nova entra ligada à de origem, sem cobrir nenhuma outra', () => {
    expect(ids(family, 'a')).toEqual(['b', 'c'])
    let map = family
    for (let i = 0; i < 12; i++) map = add(map, `n${i}`, i % 2 ? 'a' : null)
    const spots = map.nodes.map(({ x, y }) => `${x},${y}`)
    expect(new Set(spots).size).toBe(map.nodes.length)
    expect(MindMapDraftSchema.safeParse(map).success).toBe(true)
  })

  it('ligar é sem direção e não repete nem liga a ideia a ela mesma', () => {
    const linked = connect(family, 'b', 'c')
    expect(ids(linked, 'c')).toEqual(['a', 'b'])
    expect(connect(linked, 'c', 'b')).toBe(linked)
    expect(connect(linked, 'b', 'b')).toBe(linked)
    expect(ids(disconnect(linked, 'c', 'b'), 'c')).toEqual(['a'])
  })

  it('excluir a ideia leva as ligações dela, e o mapa anterior continua intacto', () => {
    const without = removeNode(family, 'a')
    expect(without).toMatchObject({ edges: [] })
    expect(without.nodes).toHaveLength(2)
    expect(family.edges).toHaveLength(2)
  })

  it('muda só a ideia pedida, e a posição cabe no contrato', () => {
    const moved = changeNode(family, 'b', { x: toPosition(10.6), y: toPosition(-1e9) })
    expect(moved.nodes[1]).toMatchObject({ text: 'b', x: 11, y: -100_000 })
    expect(moved.nodes[0]).toBe(family.nodes[0])
  })
})
