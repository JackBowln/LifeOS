import { describe, expect, it } from 'vitest'
import { INTEGRATIONS } from './status'

describe('estado das integrações', () => {
  it('ids são únicos e todos entram na Fase 3', () => {
    const ids = INTEGRATIONS.map((entry) => entry.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(INTEGRATIONS.every((entry) => entry.phase === 3)).toBe(true)
  })

  it('só o arquivo ICS está disponível; as demais dizem o que falta', () => {
    const available = INTEGRATIONS.filter((entry) => entry.state === 'disponivel').map((e) => e.id)
    expect(available).toEqual(['ics'])
    for (const entry of INTEGRATIONS.filter((item) => item.state !== 'disponivel')) {
      expect(entry.requirement.length, `${entry.id} precisa dizer o que falta`).toBeGreaterThan(0)
    }
  })
})
