import type { SongChords } from '@lifeos/contracts'
import { chordsFileOf, toSongParts } from '../domain/song-chords'

interface SongChordsDeps {
  /** Contas que podem ver a base, separadas por vírgula. Vazio: ninguém. */
  allowedUids: string
  /** Acordes por identificador da faixa. Nulo quando o arquivo não existe. */
  readFile: (path: string) => Promise<Record<string, string> | null>
}

/** Acordes da base privada, só para as contas da lista (ADR-156). */
export async function findSongChords(
  { allowedUids, readFile }: SongChordsDeps,
  uid: string,
  trackId: string,
): Promise<SongChords> {
  const allowed = allowedUids.split(',').map((entry) => entry.trim())
  if (!uid || !allowed.includes(uid)) return { status: 'unavailable' }
  const songs = await readFile(chordsFileOf(trackId))
  if (!songs) return { status: 'unavailable' }
  const parts = Object.hasOwn(songs, trackId) ? toSongParts(songs[trackId]!) : []
  return parts.length ? { status: 'found', parts } : { status: 'not_found' }
}
