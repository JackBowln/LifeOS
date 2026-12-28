import { describe, expect, it } from 'vitest'
import { INTEGRATIONS } from './status'

describe('estado das integrações', () => {
  it('ids são únicos e cada um diz a fase do roteiro (3, 4 ou 5)', () => {
    const ids = INTEGRATIONS.map((entry) => entry.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(INTEGRATIONS.every((entry) => [3, 4, 5].includes(entry.phase))).toBe(true)
  })

  it('os serviços implementados estão disponíveis; os demais dizem o que falta', () => {
    // O Google Calendar fica de fora: o estado dele depende da configuração de quem publica.
    const available = INTEGRATIONS.filter(
      (entry) => entry.state === 'disponivel' && entry.id !== 'google-calendar',
    ).map((e) => e.id)
    expect(available).toEqual([
      'ics',
      'open-library',
      'lrclib',
      'discogs',
      'spotify',
      'listenbrainz',
    ])
    for (const entry of INTEGRATIONS.filter((item) => item.state !== 'disponivel')) {
      expect(entry.requirement.length, `${entry.id} precisa dizer o que falta`).toBeGreaterThan(0)
    }
  })
})
