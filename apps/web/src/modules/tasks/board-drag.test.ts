import { describe, expect, it } from 'vitest'
import { hasLifted, LIFT_DISTANCE_PX } from './board-drag'

describe('cartão do Kanban levanta ao arrastar (ADR-079)', () => {
  const origin = { x: 100, y: 100 }

  it('um toque parado ou com tremor de poucos pixels não levanta o cartão', () => {
    expect(hasLifted(origin, { x: 100, y: 100 })).toBe(false)
    expect(hasLifted(origin, { x: 103, y: 102 })).toBe(false)
  })

  it('a partir do limite, o movimento conta como arrasto', () => {
    expect(hasLifted(origin, { x: 100 + LIFT_DISTANCE_PX, y: 100 })).toBe(true)
    expect(hasLifted(origin, { x: 80, y: 80 })).toBe(true)
  })
})
