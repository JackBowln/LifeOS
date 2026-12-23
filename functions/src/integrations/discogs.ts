import { DISCOGS_RESULTS_MAX, DiscogsReleaseSchema, type DiscogsRelease } from '@lifeos/contracts'

/** Leitura da busca do Discogs (ADR-114). O que vem fora do formato é ignorado. */

function text(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, max) : null
}

function texts(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const found = value.map((entry) => text(entry, 100)).filter((entry) => entry !== null)
  return [...new Set(found)].slice(0, 20)
}

/** O Discogs junta "Artista - Título" e numera homônimos: "Nirvana (2)". */
function splitTitle(full: string): { artist: string | null; title: string } {
  const at = full.indexOf(' - ')
  if (at < 1) return { artist: null, title: full }
  const artist = full
    .slice(0, at)
    .replace(/ \(\d+\)(?=$|,| &| \/)/g, '')
    .replace(/\*(?=$|[ ,])/g, '')
    .trim()
  return { artist: text(artist, 300), title: full.slice(at + 3).trim() || full }
}

function parseRelease(raw: unknown): DiscogsRelease | null {
  if (!raw || typeof raw !== 'object') return null
  const entry = raw as Record<string, unknown>
  const full = text(entry['title'], 500)
  if (!full) return null
  const { artist, title } = splitTitle(full)
  const year = Number(entry['year'])
  const parsed = DiscogsReleaseSchema.safeParse({
    id: entry['id'],
    title: title.slice(0, 200),
    artist,
    year: Number.isInteger(year) && year > 0 ? year : null,
    label: texts(entry['label'])[0] ?? null,
    catalogNumber: text(entry['catno'], 200),
    country: text(entry['country'], 100),
    formats: texts(entry['format']),
    genres: texts(entry['genre']),
    styles: texts(entry['style']),
  })
  return parsed.success ? parsed.data : null
}

/** Lançamentos da resposta, ou nulo quando ela não tem a lista esperada. */
export function parseDiscogsSearch(body: Record<string, unknown>): DiscogsRelease[] | null {
  if (!Array.isArray(body['results'])) return null
  return body['results']
    .map(parseRelease)
    .filter((release) => release !== null)
    .slice(0, DISCOGS_RESULTS_MAX)
}
