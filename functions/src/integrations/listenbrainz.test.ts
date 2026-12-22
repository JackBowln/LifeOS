import { describe, expect, it } from 'vitest'
import { hasListensPayload, listensUrl, parseListens } from './listenbrainz'

const listen = (overrides: Record<string, unknown> = {}) => ({
  listened_at: 1_700_000_000,
  track_metadata: { artist_name: 'Radiohead', track_name: 'Creep', release_name: 'Pablo Honey' },
  ...overrides,
})

describe('listensUrl', () => {
  it('monta o endereço com o usuário codificado e o limite de escutas', () => {
    expect(listensUrl('ana lima', 10)).toBe(
      'https://api.listenbrainz.org/1/user/ana%20lima/listens?count=10',
    )
  })

  it('com instante anterior, pede só as escutas antes dele (max_ts)', () => {
    expect(listensUrl('ana', 20, 1_700_000_000)).toBe(
      'https://api.listenbrainz.org/1/user/ana/listens?count=20&max_ts=1700000000',
    )
  })
})

describe('parseListens', () => {
  it('lê artista, faixa, álbum e instante de cada escuta', () => {
    const body = { payload: { count: 1, user_id: 'ana', listens: [listen()] } }
    expect(parseListens(body)).toEqual([
      {
        listenedAt: 1_700_000_000,
        artist: 'Radiohead',
        track: 'Creep',
        release: 'Pablo Honey',
        coverUrl: null,
      },
    ])
  })

  it('monta a capa pelos identificadores da escuta e recusa identificador estranho', () => {
    const release = 'f1418001-7f1e-46af-bfdb-95faeded8841'
    const cover = (mapping: unknown) =>
      parseListens({
        payload: {
          listens: [
            listen({
              track_metadata: { artist_name: 'A', track_name: 'B', mbid_mapping: mapping },
            }),
          ],
        },
      })[0]?.coverUrl
    expect(cover({ caa_id: 32916450708, caa_release_mbid: release })).toBe(
      `https://coverartarchive.org/release/${release}/32916450708-250.jpg`,
    )
    expect(cover({ caa_id: 1, caa_release_mbid: '../../x' })).toBeNull()
    expect(cover({ caa_id: '1/../2', caa_release_mbid: release })).toBeNull()
    expect(cover({ recording_mbid: release })).toBeNull()
    expect(cover(null)).toBeNull()
  })

  it('descarta escutas sem artista ou faixa, sem derrubar a lista', () => {
    const body = {
      payload: {
        listens: [
          listen(),
          listen({ track_metadata: { artist_name: '', track_name: 'x' } }),
          listen({ track_metadata: { track_name: 'y' } }),
          listen({ listened_at: 'agora' }),
        ],
      },
    }
    expect(parseListens(body)).toHaveLength(1)
  })

  it('álbum ausente vira nulo, e resposta sem payload vira lista vazia', () => {
    const body = {
      payload: {
        listens: [listen({ track_metadata: { artist_name: 'A', track_name: 'B' } })],
      },
    }
    expect(parseListens(body)[0]?.release).toBeNull()
    expect(parseListens({ nada: true })).toEqual([])
    expect(parseListens(null)).toEqual([])
  })
})

describe('hasListensPayload', () => {
  it('confere o envelope esperado', () => {
    expect(hasListensPayload({ payload: { listens: [] } })).toBe(true)
    expect(hasListensPayload({ payload: {} })).toBe(false)
    expect(hasListensPayload({ code: 404 })).toBe(false)
    expect(hasListensPayload(undefined)).toBe(false)
  })
})
