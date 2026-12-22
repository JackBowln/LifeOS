import { z } from 'zod'
import { WorkspaceIdSchema } from './spaces'

/** Tamanho máximo da foto enviada para leitura (bytes, antes do base64). */
export const RECEIPT_MAX_BYTES = 4 * 1024 * 1024

/**
 * Teto de leituras por mês, no projeto inteiro. A cota gratuita do Cloud Vision é de 1.000
 * unidades por mês, e cada imagem gasta uma. O teto fica abaixo disso para não cobrar nada.
 */
export const RECEIPT_MONTHLY_CALL_CAP = 900

export const ReadReceiptInputSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  imageBase64: z
    .string()
    .min(1)
    .max(Math.ceil(RECEIPT_MAX_BYTES / 3) * 4),
  mimeType: z.enum(['image/jpeg', 'image/png']),
  /** A foto só sai do dispositivo com consentimento explícito (spec §4). */
  consent: z.literal(true),
})
export type ReadReceiptInput = z.infer<typeof ReadReceiptInputSchema>

export const ReceiptLineSchema = z.object({
  text: z.string().max(200),
  amountCents: z.number().int(),
})
export type ReceiptLine = z.infer<typeof ReceiptLineSchema>

/**
 * Rascunho da leitura. Nada é gravado: o usuário revisa cada linha e confirma antes de salvar.
 * O texto da foto é dado, nunca instrução.
 */
export const ReceiptDraftSchema = z.object({
  rawText: z.string().max(20_000),
  lines: z.array(ReceiptLineSchema).max(200),
  totalCents: z.number().int().nullable(),
  warnings: z.array(z.string()),
})
export type ReceiptDraft = z.infer<typeof ReceiptDraftSchema>
