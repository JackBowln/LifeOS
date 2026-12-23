import { z } from 'zod'
import { UtcInstantSchema } from './primitives'
import { PersonalRecordBaseSchema } from './organization'

/**
 * Anotações em PDF (ADR-116), em users/{uid}/pdfAnnotations. Ficam fora do arquivo e são privadas.
 * A posição é o começo e o fim do trecho no texto da página.
 */

export const PDF_QUOTE_MAX = 1000
export const PDF_NOTE_MAX = 2000

const position = z.number().int().min(0).max(1_000_000)

const annotationFields = {
  attachmentId: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/),
  page: z.number().int().min(1).max(100_000),
  start: position,
  end: position,
  /** Trecho destacado. Vazio na anotação da página inteira, a única possível numa digitalização. */
  quote: z
    .string()
    .max(PDF_QUOTE_MAX, `Selecione um trecho menor, de até ${PDF_QUOTE_MAX} caracteres`),
  note: z.string().max(PDF_NOTE_MAX, `Use até ${PDF_NOTE_MAX} caracteres na anotação`),
}

export const PdfAnnotationDraftSchema = z
  .object({ ...annotationFields, note: z.string().trim().pipe(annotationFields.note) })
  .refine(({ quote, note }) => quote.trim() !== '' || note !== '', {
    path: ['note'],
    message: 'Selecione um trecho da página ou escreva uma anotação',
  })
  .refine(({ quote, start, end }) => (quote === '' ? start === 0 && end === 0 : end > start), {
    path: ['quote'],
    message: 'O trecho selecionado não confere com a posição',
  })
export type PdfAnnotationDraft = z.output<typeof PdfAnnotationDraftSchema>

export const PdfAnnotationSchema = PersonalRecordBaseSchema.extend({
  ...annotationFields,
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type PdfAnnotation = z.infer<typeof PdfAnnotationSchema>
