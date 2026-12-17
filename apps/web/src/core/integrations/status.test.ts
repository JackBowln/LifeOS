import { describe, expect, it } from 'vitest'
import { INTEGRATIONS } from './status'

describe('estado das integrações', () => {
  it('ids são únicos e cada um diz a fase do roteiro (3 ou 4)', () => {
    const ids = INTEGRATIONS.map((entry) => entry.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(INTEGRATIONS.every((entry) => entry.phase === 3 || entry.phase === 4)).toBe(true)
  })

  it('só ICS e Open Library (sem chave) estão disponíveis; as demais dizem o que falta', () => {
    const available = INTEGRATIONS.filter((entry) => entry.state === 'disponivel').map((e) => e.id)
    expect(available).toEqual(['ics', 'open-library'])
    for (const entry of INTEGRATIONS.filter((item) => item.state !== 'disponivel')) {
      expect(entry.requirement.length, `${entry.id} precisa dizer o que falta`).toBeGreaterThan(0)
    }
  })
})
