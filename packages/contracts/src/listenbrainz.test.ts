import { describe, expect, it } from 'vitest'
import {
  ConnectListenBrainzInputSchema,
  IntegrationStatusSchema,
  ListenBrainzRecentSchema,
} from './index'

describe('ConnectListenBrainzInputSchema', () => {
  it('aceita nome de usuário com letras, números, ponto, hífen e sublinhado, e apara espaços', () => {
    expect(ConnectListenBrainzInputSchema.parse({ username: '  ana.lima_2-x ' }).username).toBe(
      'ana.lima_2-x',
    )
  })

  it('recusa vazio, espaço no meio, barra e nome longo', () => {
    expect(ConnectListenBrainzInputSchema.safeParse({ username: '   ' }).success).toBe(false)
    expect(ConnectListenBrainzInputSchema.safeParse({ username: 'ana lima' }).success).toBe(false)
    expect(ConnectListenBrainzInputSchema.safeParse({ username: 'ana/../x' }).success).toBe(false)
    expect(ConnectListenBrainzInputSchema.safeParse({ username: 'a'.repeat(65) }).success).toBe(
      false,
    )
  })
})

describe('ListenBrainzRecentSchema', () => {
  it('aceita conta não conectada e escutas com álbum ausente', () => {
    expect(ListenBrainzRecentSchema.parse({ username: null, listens: [] })).toEqual({
      username: null,
      listens: [],
    })
    const parsed = ListenBrainzRecentSchema.parse({
      username: 'ana',
      listens: [{ listenedAt: 1_700_000_000, artist: 'A', track: 'B', release: null }],
    })
    expect(parsed.listens[0]?.release).toBeNull()
  })
})

describe('IntegrationStatusSchema com ListenBrainz', () => {
  it('aceita o status do ListenBrainz e continua recusando provedor desconhecido', () => {
    const status = {
      provider: 'listenbrainz',
      connected: true,
      connectedAt: '2026-12-18T10:00:00.000Z',
      account: 'ana',
    }
    expect(IntegrationStatusSchema.safeParse(status).success).toBe(true)
    expect(IntegrationStatusSchema.safeParse({ ...status, provider: 'youtube' }).success).toBe(
      false,
    )
  })
})
