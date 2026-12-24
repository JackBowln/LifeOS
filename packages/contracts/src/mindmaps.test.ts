import { describe, expect, it } from 'vitest'
import { MIND_MAP_NODES_MAX, MindMapDraftSchema } from './mindmaps'

const node = (id: string) => ({ id, text: id, x: 0, y: 0 })
const valid = (nodes: unknown[], edges: unknown[] = []) =>
  MindMapDraftSchema.safeParse({ title: 'Mapa', nodes, edges }).success

describe('contrato do mapa mental (LIFE-40)', () => {
  it('aceita mapa vazio e ligações em círculo', () => {
    expect(valid([])).toBe(true)
    const circle = [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
      { from: 'c', to: 'a' },
    ]
    expect(valid([node('a'), node('b'), node('c')], circle)).toBe(true)
  })

  it.each([
    ['para ideia que não existe', [{ from: 'a', to: 'x' }]],
    ['da ideia com ela mesma', [{ from: 'a', to: 'a' }]],
    [
      'repetida ao contrário',
      [
        { from: 'a', to: 'b' },
        { from: 'b', to: 'a' },
      ],
    ],
  ])('recusa ligação %s', (_, edges) => {
    expect(valid([node('a'), node('b')], edges)).toBe(false)
  })

  it('recusa id repetido, texto vazio, posição quebrada e ideias demais', () => {
    expect(valid([node('a'), node('a')])).toBe(false)
    expect(valid([{ ...node('a'), text: ' ' }])).toBe(false)
    expect(valid([{ ...node('a'), x: 1.5 }])).toBe(false)
    expect(valid(Array.from({ length: MIND_MAP_NODES_MAX + 1 }, (_, i) => node(`n${i}`)))).toBe(
      false,
    )
  })
})
