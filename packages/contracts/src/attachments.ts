import { z } from 'zod'
import { UtcInstantSchema } from './primitives'

// ---------- Anexos dos campos Imagem e Arquivo (ADR-063) ----------

/** Limites por arquivo e por campo. A cota total do espaço fica para a próxima etapa (ADR-063). */
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024
export const ATTACHMENTS_PER_FIELD_MAX = 10
export const ATTACHMENT_NAME_MAX = 120

export const IMAGE_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const FILE_CONTENT_TYPES = [
  'application/pdf',
  'text/csv',
  'text/plain',
  'text/markdown',
  'application/json',
] as const

/** Tipos aceitos por campo. A mesma lista vale para o contrato, para a interface e para o Storage. */
export function acceptedContentTypes(type: 'image' | 'file' | 'receipt'): readonly string[] {
  if (type === 'receipt') return [...IMAGE_CONTENT_TYPES, 'application/pdf']
  return type === 'image' ? IMAGE_CONTENT_TYPES : FILE_CONTENT_TYPES
}

/** Arquivo guardado no Storage. O campo do item guarda só estes metadados, nunca os bytes. */
export const AttachmentSchema = z
  .object({
    id: z
      .string()
      .min(1)
      .max(64)
      .regex(/^[A-Za-z0-9_-]+$/),
    name: z.string().trim().min(1).max(ATTACHMENT_NAME_MAX),
    contentType: z.string().max(100),
    size: z.number().int().nonnegative().max(ATTACHMENT_MAX_BYTES),
    path: z.string().max(400),
    /** Só imagens têm miniatura. Anexos antigos não têm. */
    thumbPath: z.string().max(400).optional(),
    /** Impressão da imagem, para avisar de foto repetida (ADR-112). Só em itens de coleção. */
    imageHash: z
      .string()
      .regex(/^[0-9a-f]{16}$/)
      .optional(),
    uploadedAt: UtcInstantSchema,
  })
  .refine(
    (attachment) =>
      attachment.path.startsWith('workspaces/') &&
      attachment.path.includes(`/attachments/${attachment.id}/`),
    'Caminho do arquivo não confere com o anexo',
  )
  .refine(
    (attachment) =>
      attachment.thumbPath === undefined ||
      (attachment.thumbPath.startsWith('workspaces/') &&
        attachment.thumbPath.includes(`/attachments/${attachment.id}/`)),
    'Caminho da miniatura não confere com o anexo',
  )
export type Attachment = z.infer<typeof AttachmentSchema>

/** Nome seguro para o Storage: sem barras nem caracteres de controle, e sem nomes especiais. */
export function safeFileName(name: string): string {
  const cleaned = Array.from(name.normalize('NFC'), (char) => {
    const code = char.codePointAt(0) ?? 0
    return char === '\\' || char === '/' || code < 32 || code === 127 ? '_' : char
  })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  const tail =
    cleaned.length > ATTACHMENT_NAME_MAX
      ? cleaned.slice(cleaned.length - ATTACHMENT_NAME_MAX)
      : cleaned
  return tail === '' || tail === '.' || tail === '..' ? 'arquivo' : tail
}

/** Cota de anexos por espaço (ADR-077): 1 GiB. A conta é feita pelo servidor e pelo navegador. */
export const ATTACHMENT_QUOTA_BYTES = 1024 * 1024 * 1024

/** Cabe mais um arquivo de `addBytes` sem passar da cota do espaço. */
export function fitsQuota(usedBytes: number, addBytes: number): boolean {
  return usedBytes + addBytes <= ATTACHMENT_QUOTA_BYTES
}

export const AttachmentStorageInputSchema = z.object({
  workspaceId: z.string().min(1).max(64),
})
export type AttachmentStorageInput = z.infer<typeof AttachmentStorageInputSchema>

export const AttachmentUsageSchema = z.object({
  usedBytes: z.number().int().nonnegative(),
  limitBytes: z.number().int().positive(),
})
export type AttachmentUsage = z.infer<typeof AttachmentUsageSchema>

export const CleanupAttachmentsResultSchema = z.object({
  removed: z.number().int().nonnegative(),
  kept: z.number().int().nonnegative(),
})
export type CleanupAttachmentsResult = z.infer<typeof CleanupAttachmentsResultSchema>

/** Caminho do arquivo no Storage: sempre dentro do espaço e da pasta do anexo. */
export function attachmentPath(
  workspaceId: string,
  attachmentId: string,
  fileName: string,
): string {
  return `workspaces/${workspaceId}/attachments/${attachmentId}/${safeFileName(fileName)}`
}

/**
 * Miniatura JPEG de uma imagem, na mesma pasta do anexo. O nome leva o id do anexo, para não
 * colidir com o arquivo enviado pela pessoa.
 */
export function attachmentThumbPath(workspaceId: string, attachmentId: string): string {
  return `workspaces/${workspaceId}/attachments/${attachmentId}/miniatura-${attachmentId}.jpg`
}

// ---------- Imagens dentro das notas (ADR-095) ----------

/**
 * Endereço de uma imagem enviada, no Markdown da nota: `anexo:{id}/{nome}`. Não é link público: a
 * tela monta o caminho no Storage e lê com a sessão da pessoa.
 */
export function noteImageUrl(attachmentId: string, fileName: string): string {
  const name = encodeURIComponent(safeFileName(fileName)).replace(
    /[()'*_~!]/g,
    (char) => `%${char.charCodeAt(0).toString(16)}`,
  )
  return `anexo:${attachmentId}/${name}`
}

export function parseNoteImageUrl(url: string): { id: string; name: string } | null {
  const match = /^anexo:([A-Za-z0-9_-]{1,64})\/([^/\s]+)$/.exec(url)
  if (!match?.[1] || !match[2]) return null
  try {
    return { id: match[1], name: decodeURIComponent(match[2]) }
  } catch {
    return null
  }
}

/** Ids das imagens citadas no texto de uma nota. A limpeza de anexos os trata como em uso. */
export function noteImageIds(body: string): string[] {
  return Array.from(body.matchAll(/anexo:([A-Za-z0-9_-]{1,64})\//g), (match) => match[1] ?? '')
}
