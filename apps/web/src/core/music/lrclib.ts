import { z } from 'zod'
import { timedLines, type LyricLine } from './lyrics-sync'

/**
 * Letras pela LRCLIB (ADR-092), sem chave. Só título e artista saem do app, e só quando a pessoa
 * pede. A LRCLIB não informa a licença das letras: o texto fica na memória desta aba e nunca é
 * gravado. Uma consulta por vez, e o Retry-After é respeitado, como o serviço pede.
 */
export const LRCLIB_HOST = 'https://lrclib.net'
export const LYRICS_TIMEOUT_MS = 10_000

export interface Lyrics {
  id: number
  title: string
  artist: string
  album: string | null
  /** Segundos. */
  duration: number | null
  /** Vazio em faixa instrumental. */
  text: string
  /** Versos com o tempo de cada um; vazio quando a LRCLIB não os tem. */
  lines: LyricLine[]
}

export type LyricsFailure = 'not-found' | 'busy' | 'network'
export type LyricsResult<T> = { ok: true; value: T } | { ok: false; reason: LyricsFailure }

const RecordSchema = z.object({
  id: z.number().int().positive(),
  trackName: z.string().min(1),
  artistName: z.string(),
  albumName: z.string().nullish(),
  duration: z.number().nonnegative().nullish(),
  instrumental: z.boolean().nullish(),
  plainLyrics: z.string().nullish(),
  syncedLyrics: z.string().nullish(),
})

/** Registro sem letra e que não é instrumental não serve: fica de fora. */
function toLyrics(value: unknown): Lyrics | null {
  const parsed = RecordSchema.safeParse(value)
  if (!parsed.success) return null
  const record = parsed.data
  const text = (
    record.plainLyrics ||
    record.syncedLyrics?.replace(/^(\[[\d:.]+\]\s*)+/gm, '') ||
    ''
  ).trim()
  if (!text && !record.instrumental) return null
  return {
    id: record.id,
    title: record.trackName,
    artist: record.artistName,
    album: record.albumName || null,
    duration: record.duration ?? null,
    text,
    lines: timedLines(record.syncedLyrics ?? ''),
  }
}

const cache = new Map<number, Lyrics>()
let blockedUntil = 0
let queue: Promise<unknown> = Promise.resolve()

/** Para testes. */
export function resetLyrics(): void {
  cache.clear()
  blockedUntil = 0
}

async function request(path: string, fetchImpl: typeof fetch): Promise<LyricsResult<unknown>> {
  if (Date.now() < blockedUntil) return { ok: false, reason: 'busy' }
  try {
    const response = await fetchImpl(`${LRCLIB_HOST}${path}`, {
      headers: { Accept: 'application/json', 'Lrclib-Client': 'LifeOS' },
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(LYRICS_TIMEOUT_MS),
    })
    if (response.status === 429 || response.status === 503) {
      const seconds = Number(response.headers.get('Retry-After')) || 30
      blockedUntil = Date.now() + seconds * 1000 * (1 + Math.random() * 0.3)
      return { ok: false, reason: 'busy' }
    }
    if (response.status === 404) return { ok: false, reason: 'not-found' }
    if (!response.ok) return { ok: false, reason: 'network' }
    return { ok: true, value: await response.json() }
  } catch {
    return { ok: false, reason: 'network' }
  }
}

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task)
  queue = next.catch(() => undefined)
  return next
}

export function searchLyrics(
  title: string,
  artist: string,
  fetchImpl: typeof fetch = fetch,
): Promise<LyricsResult<Lyrics[]>> {
  const params = new URLSearchParams({ track_name: title })
  if (artist) params.set('artist_name', artist)
  return enqueue(async () => {
    const result = await request(`/api/search?${params.toString()}`, fetchImpl)
    if (!result.ok) return result
    const list = (Array.isArray(result.value) ? result.value : [])
      .map(toLyrics)
      .filter((item) => item !== null)
    list.forEach((item) => cache.set(item.id, item))
    return list.length ? { ok: true, value: list } : { ok: false, reason: 'not-found' }
  })
}

export function getLyrics(
  id: number,
  fetchImpl: typeof fetch = fetch,
): Promise<LyricsResult<Lyrics>> {
  return enqueue(async () => {
    const cached = cache.get(id)
    if (cached) return { ok: true, value: cached }
    const result = await request(`/api/get/${id}`, fetchImpl)
    if (!result.ok) return result
    const lyrics = toLyrics(result.value)
    if (!lyrics) return { ok: false, reason: 'not-found' }
    cache.set(id, lyrics)
    return { ok: true, value: lyrics }
  })
}
