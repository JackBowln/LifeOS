import { SONG_PART_KINDS, type SongPart } from '@lifeos/contracts'

/**
 * Escrita da base para a do app: Fsmin → F#m, Bno3d → B5, C/Gs → C/G#. O "s" de "sus" não é
 * sustenido. O que não tem regra fica como veio, sem adivinhar.
 */
export function toChordName(source: string): string {
  return source
    .replace(/^([A-G])s(?!us)/, '$1#')
    .replace(/\/([A-G])s$/, '/$1#')
    .replace(/\/$/, '')
    .replace('no3d', '5')
    .replace('min', 'm')
    .replace(/(?<!u)s(?=\d)/g, '#')
}

/** "<verse_1> C F <chorus_1> G" em partes. Parte sem acordes não entra. */
export function toSongParts(source: string): SongPart[] {
  const parts: SongPart[] = []
  let part: SongPart = { kind: null, number: null, chords: [] }
  for (const token of source.split(/\s+/).filter(Boolean)) {
    const tag = /^<([a-z]+)_(\d+)>$/.exec(token)
    if (tag) {
      const kind = SONG_PART_KINDS.find((known) => known === tag[1]) ?? null
      part = { kind, number: kind && Number(tag[2]), chords: [] }
      continue
    }
    if (part.chords.length === 0) parts.push(part)
    part.chords.push(toChordName(token))
  }
  return parts
}

/** Arquivo do índice em que a faixa está. Em hexadecimal: "0a" e "0A" são o mesmo nome no macOS. */
export function chordsFileOf(trackId: string): string {
  return `private/chords/v1/${Buffer.from(trackId.slice(0, 2)).toString('hex')}.json.gz`
}
