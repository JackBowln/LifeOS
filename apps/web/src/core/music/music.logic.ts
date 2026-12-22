import type { ListenBrainzListen } from '@lifeos/contracts'

/**
 * Histórico de música (ADR-052). Funções puras sobre as escutas já carregadas: o repertório é
 * calculado a partir delas, sem guardar nada no Firestore.
 */

export interface RankedArtist {
  artist: string
  plays: number
}

export interface RankedTrack {
  artist: string
  track: string
  plays: number
  /** Capa da escuta mais recente que tem capa. */
  coverUrl: string | null
}

/** Mesmo instante, artista e faixa são a mesma escuta: evita repetir quando as páginas se tocam. */
function listenKey(listen: ListenBrainzListen): string {
  return `${listen.listenedAt}\u0000${listen.artist}\u0000${listen.track}`
}

/**
 * Junta uma página ao histórico já carregado, sem repetir escutas. Do mais recente para o mais
 * antigo.
 */
export function mergeListens(
  current: readonly ListenBrainzListen[],
  page: readonly ListenBrainzListen[],
): ListenBrainzListen[] {
  const seen = new Set<string>()
  const merged: ListenBrainzListen[] = []
  for (const listen of [...current, ...page]) {
    const key = listenKey(listen)
    if (seen.has(key)) continue
    seen.add(key)
    merged.push(listen)
  }
  return merged.sort((a, b) => b.listenedAt - a.listenedAt)
}

/** Artistas mais tocados (empate: ordem alfabética). */
export function topArtists(listens: readonly ListenBrainzListen[], limit = 5): RankedArtist[] {
  const counts = new Map<string, number>()
  for (const listen of listens) {
    counts.set(listen.artist, (counts.get(listen.artist) ?? 0) + 1)
  }
  return [...counts]
    .map(([artist, plays]) => ({ artist, plays }))
    .sort((a, b) => b.plays - a.plays || a.artist.localeCompare(b.artist, 'pt-BR'))
    .slice(0, limit)
}

/** Faixas mais tocadas, contadas por artista e nome da faixa (empate: ordem alfabética). */
export function topTracks(listens: readonly ListenBrainzListen[], limit = 5): RankedTrack[] {
  const counts = new Map<string, RankedTrack>()
  for (const listen of listens) {
    const key = `${listen.artist}\u0000${listen.track}`
    const current = counts.get(key)
    if (current) {
      current.plays += 1
      current.coverUrl ??= listen.coverUrl
    } else {
      const { artist, track, coverUrl } = listen
      counts.set(key, { artist, track, coverUrl, plays: 1 })
    }
  }
  return [...counts.values()]
    .sort(
      (a, b) =>
        b.plays - a.plays ||
        a.artist.localeCompare(b.artist, 'pt-BR') ||
        a.track.localeCompare(b.track, 'pt-BR'),
    )
    .slice(0, limit)
}

/** Quantos artistas diferentes aparecem nas escutas carregadas. */
export function distinctArtists(listens: readonly ListenBrainzListen[]): number {
  return new Set(listens.map((listen) => listen.artist)).size
}
