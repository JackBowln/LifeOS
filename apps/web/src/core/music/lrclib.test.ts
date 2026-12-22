import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getLyrics, resetLyrics, searchLyrics } from './lrclib'

const record = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  trackName: 'Barco',
  artistName: 'Banda Teste',
  albumName: 'Disco',
  duration: 200,
  instrumental: false,
  plainLyrics: 'Verso inventado\n',
  syncedLyrics: null,
  ...extra,
})

function reply(body: unknown, init: ResponseInit = {}) {
  return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), init))
}

beforeEach(() => resetLyrics())
afterEach(() => vi.useRealTimers())

describe('LRCLIB', () => {
  it('envia só título e artista, e identifica o app', async () => {
    const fetchImpl = reply([record(1)])
    await searchLyrics('Barco & mar', 'Banda', fetchImpl)
    const [url, init] = fetchImpl.mock.calls[0]!
    expect(url).toBe('https://lrclib.net/api/search?track_name=Barco+%26+mar&artist_name=Banda')
    expect(init?.headers).toMatchObject({ 'Lrclib-Client': 'LifeOS' })
  })

  it('descarta registros sem letra; tira os tempos quando só há letra sincronizada', async () => {
    const result = await searchLyrics(
      'Barco',
      '',
      reply([
        record(1, { plainLyrics: null }),
        record(2, { plainLyrics: null, syncedLyrics: '[00:01.00] Um\n[00:02.50] Dois' }),
        record(3, { plainLyrics: null, instrumental: true }),
        { id: 'x' },
      ]),
    )
    expect(result.ok && result.value.map(({ id, text }) => [id, text])).toEqual([
      [2, 'Um\nDois'],
      [3, ''],
    ])
  })

  it('letra achada na busca não é pedida de novo; por id, consulta uma vez', async () => {
    await searchLyrics('Barco', '', reply([record(1)]))
    const fetchImpl = reply(record(9))
    expect((await getLyrics(1, fetchImpl)).ok).toBe(true)
    expect(fetchImpl).not.toHaveBeenCalled()
    await getLyrics(9, fetchImpl)
    await getLyrics(9, fetchImpl)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('separa não encontrada de falha de rede', async () => {
    expect(await searchLyrics('X', '', reply([]))).toEqual({ ok: false, reason: 'not-found' })
    expect(await getLyrics(5, reply({}, { status: 404 }))).toEqual({
      ok: false,
      reason: 'not-found',
    })
    const offline = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await getLyrics(5, offline)).toEqual({ ok: false, reason: 'network' })
  })

  it('com 429, não consulta de novo antes do Retry-After', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const busy = reply({}, { status: 429, headers: { 'Retry-After': '10' } })
    expect(await getLyrics(7, busy)).toEqual({ ok: false, reason: 'busy' })
    const fetchImpl = reply(record(7))
    vi.advanceTimersByTime(9_000)
    expect(await getLyrics(7, fetchImpl)).toEqual({ ok: false, reason: 'busy' })
    expect(fetchImpl).not.toHaveBeenCalled()
    vi.advanceTimersByTime(5_000)
    expect((await getLyrics(7, fetchImpl)).ok).toBe(true)
  })

  it('faz uma consulta por vez', async () => {
    let running = 0
    let peak = 0
    const slow = vi.fn<typeof fetch>(async () => {
      peak = Math.max(peak, (running += 1))
      await new Promise((resolve) => setTimeout(resolve, 5))
      running -= 1
      return new Response(JSON.stringify([record(1)]))
    })
    await Promise.all([searchLyrics('A', '', slow), searchLyrics('B', '', slow)])
    expect(slow).toHaveBeenCalledTimes(2)
    expect(peak).toBe(1)
  })
})
