import { z } from 'zod'
import { SpotifyTrackIdSchema } from './integrations'

/** Acordes de uma faixa, vindos da base privada (ADR-156). */
export const SONG_PART_KINDS = [
  'intro',
  'verse',
  'chorus',
  'bridge',
  'instrumental',
  'interlude',
  'solo',
  'outro',
] as const

export const SongChordsInputSchema = z.strictObject({ trackId: SpotifyTrackIdSchema })
export type SongChordsInput = z.infer<typeof SongChordsInputSchema>

export const SongPartSchema = z.object({
  /** Nulo: a base traz só a sequência, sem dizer que parte é. */
  kind: z.enum(SONG_PART_KINDS).nullable(),
  number: z.number().int().positive().nullable(),
  // Na base, a maior faixa tem 136 partes, e a maior parte, 2.261 acordes.
  chords: z.array(z.string().min(1).max(40)).min(1).max(3000),
})
export type SongPart = z.infer<typeof SongPartSchema>

export const SongChordsSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('found'), parts: z.array(SongPartSchema).min(1).max(200) }),
  z.object({ status: z.literal('not_found') }),
  /** Conta sem acesso à base, ou base ainda não instalada. */
  z.object({ status: z.literal('unavailable') }),
])
export type SongChords = z.infer<typeof SongChordsSchema>
