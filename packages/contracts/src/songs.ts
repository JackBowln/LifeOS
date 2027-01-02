import { z } from 'zod'
import { UtcInstantSchema } from './primitives'
import { PersonalRecordBaseSchema } from './organization'
import { SpotifyTrackIdSchema } from './integrations'
import { searchKeyOf } from './work'

/**
 * Músicas guardadas (ADR-092), em users/{uid}/songs. A cifra é texto que a própria pessoa digita ou
 * cola, sempre com a origem. Da letra buscada na LRCLIB só se guarda o identificador, nunca o texto.
 */

export const SONG_LICENSES = [
  'desconhecida',
  'propria',
  'livre',
  'dominio-publico',
  'protegida',
] as const
export type SongLicense = (typeof SONG_LICENSES)[number]

export const SONG_TEXT_MAX = 200
export const SONG_CHART_MAX = 20_000
export const SONG_SOURCE_MAX = 300
export const SONG_LISTS_MAX = 20
export const SONG_LIST_NAME_MAX = 60

const SongListNameSchema = z
  .string()
  .trim()
  .min(1, 'Informe o nome da lista')
  .max(SONG_LIST_NAME_MAX, `Use até ${SONG_LIST_NAME_MAX} caracteres no nome da lista`)

const songFields = {
  title: z.string().min(1).max(SONG_TEXT_MAX),
  artist: z.string().max(SONG_TEXT_MAX),
  /** Cifra ou letra em texto: acordes sobre a letra, ou entre colchetes (ChordPro). */
  chart: z.string().max(SONG_CHART_MAX),
  chartSource: z.string().max(SONG_SOURCE_MAX),
  chartLicense: z.enum(SONG_LICENSES),
  /** Registro escolhido na LRCLIB. */
  lyricsId: z.number().int().positive().nullable(),
  spotifyTrackId: SpotifyTrackIdSchema.nullable(),
  /** Favorita e listas (ADR-124). O padrão cobre músicas gravadas antes destes campos. */
  favorite: z.boolean().default(false),
  /** Nomes das listas em que a música está. A lista existe enquanto tiver uma música. */
  lists: z
    .array(SongListNameSchema)
    .max(SONG_LISTS_MAX, `Use até ${SONG_LISTS_MAX} listas por música`)
    .default([]),
}

export const SongDraftSchema = z
  .object({
    ...songFields,
    title: z
      .string()
      .trim()
      .min(1, 'Informe o título')
      .max(SONG_TEXT_MAX, `Use até ${SONG_TEXT_MAX} caracteres no título`),
    artist: z
      .string()
      .trim()
      .max(SONG_TEXT_MAX, `Use até ${SONG_TEXT_MAX} caracteres no artista`)
      .default(''),
    chart: z
      .string()
      .max(SONG_CHART_MAX, `A cifra passa de ${SONG_CHART_MAX.toLocaleString('pt-BR')} caracteres`)
      .default(''),
    chartSource: z
      .string()
      .trim()
      .max(SONG_SOURCE_MAX, `Use até ${SONG_SOURCE_MAX} caracteres na origem`)
      .default(''),
    chartLicense: songFields.chartLicense.default('desconhecida'),
    lyricsId: songFields.lyricsId.default(null),
    spotifyTrackId: songFields.spotifyTrackId.default(null),
  })
  .refine((draft) => draft.chart.trim() === '' || draft.chartSource !== '', {
    path: ['chartSource'],
    message: 'Informe de onde veio a cifra',
  })
export type SongDraft = z.output<typeof SongDraftSchema>

export const SongSchema = PersonalRecordBaseSchema.extend({
  ...songFields,
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type Song = z.infer<typeof SongSchema>

export function songSearchKey(draft: { title: string; artist: string }): string {
  return searchKeyOf(draft.title, draft.artist)
}

/** Arquivo compactado e em base64. O documento do Firestore aceita até 1 MiB. */
export const SONG_SCORE_DATA_MAX = 900_000

const songScoreFields = {
  fileName: z.string().trim().min(1).max(SONG_TEXT_MAX),
  source: z
    .string()
    .trim()
    .min(1, 'Informe de onde veio o arquivo')
    .max(SONG_SOURCE_MAX, `Use até ${SONG_SOURCE_MAX} caracteres na origem`),
  license: z.enum(SONG_LICENSES),
  data: z
    .string()
    .min(1)
    .max(SONG_SCORE_DATA_MAX, 'Este arquivo é grande demais, mesmo compactado.'),
}
export const SongScoreDraftSchema = z.object(songScoreFields)
export type SongScoreDraft = z.infer<typeof SongScoreDraftSchema>

/**
 * Partitura ou tablatura de uma música (ADR-170), em users/{uid}/songScores. O id é o da música, e o
 * documento não muda: trocar o arquivo é remover e anexar outro.
 */
export const SongScoreSchema = PersonalRecordBaseSchema.extend({
  ...songScoreFields,
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type SongScore = z.infer<typeof SongScoreSchema>
