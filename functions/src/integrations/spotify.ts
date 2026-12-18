import { z } from 'zod'
import type { SpotifyAction, SpotifyPlayback, SpotifyTrack } from '@lifeos/contracts'
import type { HttpRequest } from './providers'

/**
 * Spotify (seção 3): montagem e leitura das respostas da Web API. Funções puras: não chamam a rede.
 * A leitura de reprodução vem de `me/player/currently-playing`; o histórico, de `recently-played`.
 */

const API = 'https://api.spotify.com/v1'

export const spotifyCurrentlyPlayingUrl = `${API}/me/player/currently-playing`
export const spotifyRecentUrl = (limit: number) => `${API}/me/player/recently-played?limit=${limit}`

/** Comandos de reprodução no dispositivo ativo. Sem `device_id`: o Spotify usa o ativo. */
export const SPOTIFY_COMMANDS: Record<SpotifyAction, { method: 'PUT' | 'POST'; url: string }> = {
  play: { method: 'PUT', url: `${API}/me/player/play` },
  pause: { method: 'PUT', url: `${API}/me/player/pause` },
  next: { method: 'POST', url: `${API}/me/player/next` },
  previous: { method: 'POST', url: `${API}/me/player/previous` },
}

export function spotifyRefreshRequest(input: {
  refreshToken: string
  clientId: string
  clientSecret: string
}): HttpRequest {
  const basic = Buffer.from(`${input.clientId}:${input.clientSecret}`).toString('base64')
  return {
    url: 'https://accounts.spotify.com/api/token',
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: input.refreshToken,
    }).toString(),
  }
}

// ---------- Respostas da API ----------

const TrackItem = z.object({
  type: z.literal('track'),
  name: z.string(),
  duration_ms: z.number(),
  external_urls: z.object({ spotify: z.string().optional() }).optional(),
  artists: z.array(z.object({ name: z.string() })),
  album: z
    .object({
      name: z.string(),
      images: z.array(z.object({ url: z.string(), width: z.number().nullish() })),
    })
    .optional(),
})

const CurrentlyPlaying = z.object({
  is_playing: z.boolean(),
  progress_ms: z.number().nullish(),
  item: z.unknown(),
})

const Recent = z.object({
  items: z.array(z.object({ played_at: z.string(), track: z.unknown() })),
})

type TrackItemValue = z.infer<typeof TrackItem>

/** Só faixas musicais. Episódios de podcast e itens desconhecidos ficam de fora. */
function toTrack(value: unknown, progressMs: number | null): SpotifyTrack | null {
  const parsed = TrackItem.safeParse(value)
  if (!parsed.success) return null
  const item: TrackItemValue = parsed.data
  const url = item.external_urls?.spotify ?? null
  return {
    name: item.name,
    artist: item.artists.map((artist) => artist.name).join(', '),
    album: item.album?.name ?? null,
    imageUrl: pickImage(item.album?.images ?? []),
    url: url?.startsWith('https://') ? url : null,
    durationMs: item.duration_ms,
    progressMs,
  }
}

/** Capa mais próxima de 300 px. Só aceita https, como o contrato exige. */
function pickImage(images: { url: string; width?: number | null }[]): string | null {
  const secure = images.filter((image) => image.url.startsWith('https://'))
  if (secure.length === 0) return null
  let best = secure[0]!
  for (const image of secure) {
    if (Math.abs((image.width ?? 0) - 300) < Math.abs((best.width ?? 0) - 300)) best = image
  }
  return best.url
}

export interface CurrentSnapshot {
  track: SpotifyTrack
  isPlaying: boolean
}

/** Reprodução atual. Resposta vazia (204) ou sem faixa musical vira nulo. */
export function parseCurrentlyPlaying(body: unknown): CurrentSnapshot | null {
  if (body === null) return null
  const parsed = CurrentlyPlaying.safeParse(body)
  if (!parsed.success) return null
  const progressMs = parsed.data.progress_ms ?? null
  const track = toTrack(parsed.data.item, progressMs)
  return track ? { track, isPlaying: parsed.data.is_playing } : null
}

export interface RecentSnapshot {
  track: SpotifyTrack
  playedAt: string
}

/** Faixas do histórico, mais novas primeiro. Itens que não são faixa musical ficam de fora. */
export function parseRecentList(body: unknown): RecentSnapshot[] {
  const parsed = Recent.safeParse(body)
  if (!parsed.success) return []
  const list: RecentSnapshot[] = []
  for (const entry of parsed.data.items) {
    const track = toTrack(entry.track, null)
    if (track) list.push({ track, playedAt: entry.played_at })
  }
  return list
}

/** Última faixa do histórico. */
export function parseRecent(body: unknown): RecentSnapshot | null {
  return parseRecentList(body)[0] ?? null
}

/**
 * Estado exibido. Reprodução atual manda; sem ela, a última faixa do histórico aparece como
 * 'last', nunca como reprodução ao vivo.
 */
export function playbackState(input: {
  current: CurrentSnapshot | null
  recent: RecentSnapshot | null
  fetchedAt: string
  canControl: boolean
}): SpotifyPlayback {
  const base = {
    connected: true,
    fetchedAt: input.fetchedAt,
    canControl: input.canControl,
    issue: null,
  }
  if (input.current) {
    return {
      ...base,
      state: input.current.isPlaying ? 'playing' : 'paused',
      track: input.current.track,
      playedAt: null,
    }
  }
  if (input.recent) {
    return { ...base, state: 'last', track: input.recent.track, playedAt: input.recent.playedAt }
  }
  return { ...base, state: 'none', track: null, playedAt: null }
}

export function disconnectedPlayback(fetchedAt: string): SpotifyPlayback {
  return {
    connected: false,
    state: 'none',
    track: null,
    playedAt: null,
    fetchedAt,
    canControl: false,
    issue: null,
  }
}
