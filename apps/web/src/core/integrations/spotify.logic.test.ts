import { describe, expect, it } from 'vitest'
import type { SpotifyPlayback } from '@lifeos/contracts'
import { issueText, primaryAction, showsControls } from './spotify.logic'

const base: SpotifyPlayback = {
  connected: true,
  state: 'playing',
  track: null,
  playedAt: null,
  fetchedAt: '2026-12-17T10:00:00.000Z',
  canControl: true,
  issue: null,
}

describe('exibição do Spotify', () => {
  it('o botão principal pausa quando tocando e reproduz nos outros estados', () => {
    expect(primaryAction('playing')).toBe('pause')
    expect(primaryAction('paused')).toBe('play')
    expect(primaryAction('last')).toBe('play')
    expect(primaryAction('none')).toBe('play')
  })

  it('controles só aparecem com faixa ativa e permissão de controle', () => {
    expect(showsControls(base)).toBe(true)
    expect(showsControls({ ...base, state: 'paused' })).toBe(true)
    expect(showsControls({ ...base, state: 'last' })).toBe(false)
    expect(showsControls({ ...base, canControl: false })).toBe(false)
  })

  it('pendência de conexão tem texto próprio, e nenhum texto sem pendência', () => {
    expect(issueText('reauth')).toMatch(/Conecte de novo/)
    expect(issueText('scope')).toMatch(/permissão/)
    expect(issueText(null)).toBeNull()
  })
})
