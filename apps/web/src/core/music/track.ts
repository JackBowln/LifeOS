import {
  SpotifyTrackSchema,
  searchKeyOf,
  type SongPart,
  type SpotifyTrack,
} from '@lifeos/contracts'
import { spotifyTrackIdFrom, type ChartLine } from './chart.logic'
import type { Lyrics } from './lrclib'

/** Página de tocar uma faixa do Spotify sem salvá-la (ADR-155). */

/** Endereço da página. Os dados da faixa vão no histórico, não no link; nulo sem identificador. */
export function trackRoute(track: SpotifyTrack) {
  const trackId = spotifyTrackIdFrom(track.url ?? '')
  return (
    trackId && {
      name: 'track',
      params: { trackId },
      state: { track: JSON.stringify(track) },
    }
  )
}

/** Faixa guardada no histórico, só se for a do endereço. */
export function trackFromState(state: unknown, trackId: string): SpotifyTrack | null {
  try {
    const parsed = SpotifyTrackSchema.safeParse(
      JSON.parse((state as { track: string } | null)?.track ?? 'null'),
    )
    return parsed.success && spotifyTrackIdFrom(parsed.data.url ?? '') === trackId
      ? parsed.data
      : null
  } catch {
    return null
  }
}

/** Título e artista para buscar letra e cifra, sem "Remastered" nem participações. */
export function searchTerms(track: SpotifyTrack): { title: string; artist: string } {
  const title = track.name
    .replace(
      /\s+-\s+(\d{4}\s+)?(digital(ly)?\s+)?remaster(ed|izad[oa])?(\s+\d{4})?(\s+version)?$/i,
      '',
    )
    .replace(/\s*[([](feat|ft)\.?\s[^)\]]*[)\]]/i, '')
    .trim()
  return { title: title || track.name, artist: track.mainArtist?.name ?? track.artist }
}

/** Diferença de duração aceita, em segundos, como faz a própria LRCLIB. */
const DURATION_TOLERANCE = 2

/**
 * Registro com o mesmo título, artista e duração, de preferência com os tempos dos versos. Nulo na
 * dúvida: a pessoa escolhe.
 */
export function exactLyrics(
  options: readonly Lyrics[],
  wanted: { title: string; artist: string; durationMs: number },
): Lyrics | null {
  const same = options.filter(
    (option) =>
      searchKeyOf(option.title) === searchKeyOf(wanted.title) &&
      searchKeyOf(option.artist) === searchKeyOf(wanted.artist) &&
      option.duration !== null &&
      Math.abs(option.duration - wanted.durationMs / 1000) <= DURATION_TOLERANCE,
  )
  return same.find((option) => option.lines.length > 0) ?? same[0] ?? null
}

const PART_LABEL: Record<NonNullable<SongPart['kind']>, string> = {
  intro: 'Intro',
  verse: 'Verso',
  chorus: 'Refrão',
  bridge: 'Ponte',
  instrumental: 'Instrumental',
  interlude: 'Interlúdio',
  solo: 'Solo',
  outro: 'Final',
}

/** Partes da base como linhas de cifra, só com acordes. O número aparece quando a parte se repete. */
export function partLines(parts: readonly SongPart[]): ChartLine[] {
  return parts.flatMap(({ kind, number, chords }): ChartLine[] => {
    const repeats = parts.filter((part) => part.kind === kind).length > 1
    const line: ChartLine = { kind: 'line', words: chords.map((chord) => [{ chord, text: '' }]) }
    return kind
      ? [{ kind: 'section', text: PART_LABEL[kind] + (repeats ? ` ${number}` : '') }, line]
      : [line]
  })
}

export function cifraClubUrl(title: string, artist: string): string {
  return `https://www.cifraclub.com.br/?q=${encodeURIComponent(`${title} ${artist}`.trim())}`
}
