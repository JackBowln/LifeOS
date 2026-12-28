import { z } from 'zod'
import { UtcInstantSchema } from './primitives'
import { RecordBaseSchema } from './records'

/**
 * Locais, mapas e tempo de deslocamento (ADR-144). Os locais ficam no espaço ativo. Endereço e tempo
 * vêm do openrouteservice, pelo servidor: só o texto do endereço e as coordenadas saem do app.
 */

export const PLACE_NAME_MAX = 120
export const PLACE_ADDRESS_MAX = 300
/** Texto da busca: o local e o destino de uma viagem juntos cabem nele. */
export const PLACE_QUERY_MAX = 402
export const PLACE_MATCHES_MAX = 5

const pointFields = {
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
}
export const PointSchema = z.object(pointFields)
export type Point = z.infer<typeof PointSchema>

/** Endereço como o serviço o escreve, para a pessoa conferir se é o lugar certo. */
export const PlaceMatchSchema = z.object({
  address: z.string().trim().min(1).max(PLACE_ADDRESS_MAX),
  ...pointFields,
})
export type PlaceMatch = z.infer<typeof PlaceMatchSchema>

export const PlaceDraftSchema = PlaceMatchSchema.extend({
  name: z
    .string()
    .trim()
    .min(1, 'Informe o nome do local')
    .max(PLACE_NAME_MAX, `Use até ${PLACE_NAME_MAX} caracteres`),
})
export type PlaceDraft = z.infer<typeof PlaceDraftSchema>

export const PlaceSchema = RecordBaseSchema.extend({
  ...PlaceDraftSchema.shape,
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type Place = z.infer<typeof PlaceSchema>

export const SearchPlacesInputSchema = z.object({
  text: z.string().trim().min(3).max(PLACE_QUERY_MAX),
})
export const SearchPlacesSchema = z.object({
  matches: z.array(PlaceMatchSchema).max(PLACE_MATCHES_MAX),
})

export const TRAVEL_MODES = ['carro', 'a-pe', 'bicicleta'] as const
export type TravelMode = (typeof TRAVEL_MODES)[number]

export const TravelTimeInputSchema = z.object({
  mode: z.enum(TRAVEL_MODES),
  from: PointSchema,
  to: PointSchema,
})
export type TravelTimeInput = z.infer<typeof TravelTimeInputSchema>

export const TravelRouteSchema = z.object({
  seconds: z.number().nonnegative(),
  meters: z.number().nonnegative(),
})
export type TravelRoute = z.infer<typeof TravelRouteSchema>

/** Rota nula: o serviço respondeu que não há caminho entre os dois pontos. */
export const TravelTimeSchema = z.object({ route: TravelRouteSchema.nullable() })
