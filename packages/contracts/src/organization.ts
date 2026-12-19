import { z } from 'zod'
import { CivilDateSchema, UtcInstantSchema } from './primitives'
import { RecordBaseSchema } from './records'
import { searchKeyOf } from './work'
import { isValidBarcode, normalizeBarcode } from './barcode'

/**
 * Organização pessoal (Fase 4, ADR-041 a ADR-043). Notas e coleções vivem no espaço; diário e
 * documentos são privados do usuário e ficam em users/{uid}, fora de qualquer espaço.
 */

/** Base de registros pessoais: mesmos campos de RecordBase, com o dono no lugar do espaço. */
export const PersonalRecordBaseSchema = RecordBaseSchema.omit({ workspaceId: true }).extend({
  ownerId: z.string().min(1),
})

const TitleSchema = z.string().trim().min(1, 'Informe um título').max(200, 'Use até 200 caracteres')
const TextSchema = (max: number) => z.string().max(max, `Use até ${max} caracteres`)

// ---------- Notas em Markdown ----------

export const NOTE_BODY_MAX = 20_000
export const NOTE_TAGS_MAX = 10
export const TAG_MAX = 30

export const TagSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Etiqueta vazia')
  .max(TAG_MAX, `Use até ${TAG_MAX} caracteres por etiqueta`)
  .regex(/^[^\s,#]+$/, 'Use uma palavra por etiqueta, sem espaços, vírgulas ou #')

/** Etiquetas repetidas são descartadas, sem erro: a ordem da primeira ocorrência é mantida. */
const TagsSchema = z
  .array(TagSchema)
  .max(NOTE_TAGS_MAX, `Use até ${NOTE_TAGS_MAX} etiquetas por nota`)
  .transform((tags) => [...new Set(tags)])

export const NoteDraftSchema = z.object({
  title: TitleSchema,
  body: TextSchema(NOTE_BODY_MAX).default(''),
  tags: TagsSchema.default([]),
})
export type NoteDraft = z.infer<typeof NoteDraftSchema>

export const NoteSchema = RecordBaseSchema.extend({
  title: TitleSchema,
  body: TextSchema(NOTE_BODY_MAX),
  tags: z.array(TagSchema).max(NOTE_TAGS_MAX),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type Note = z.infer<typeof NoteSchema>

/** Chave de busca de nota: título, etiquetas e corpo, sem acento e sem maiúsculas. */
export function noteSearchKey(draft: { title: string; body: string; tags: string[] }): string {
  return searchKeyOf(draft.title, draft.tags.join(' '), draft.body)
}

// ---------- Diário privado ----------

export const JOURNAL_BODY_MAX = 5000

export const JournalDraftSchema = z.object({
  date: CivilDateSchema,
  body: z
    .string()
    .trim()
    .min(1, 'Escreva algo na entrada')
    .max(JOURNAL_BODY_MAX, `Use até ${JOURNAL_BODY_MAX} caracteres`),
})
export type JournalDraft = z.infer<typeof JournalDraftSchema>

export const JournalEntrySchema = PersonalRecordBaseSchema.extend({
  date: CivilDateSchema,
  body: TextSchema(JOURNAL_BODY_MAX),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type JournalEntry = z.infer<typeof JournalEntrySchema>

// ---------- Documentos com vencimento ----------

export const DOCUMENT_CATEGORIES = [
  'identidade',
  'faculdade',
  'conducao',
  'contrato',
  'recibo',
  'garantia',
  'outro',
] as const
export const DocumentCategorySchema = z.enum(DOCUMENT_CATEGORIES)
export type DocumentCategory = z.infer<typeof DocumentCategorySchema>

export const REMINDER_MAX_DAYS = 365
export const DOCUMENT_NOTES_MAX = 2000

const DocumentFields = {
  title: TitleSchema,
  category: DocumentCategorySchema,
  issueDate: CivilDateSchema.nullable(),
  expiryDate: CivilDateSchema.nullable(),
  reminderDays: z.number().int().min(0).max(REMINDER_MAX_DAYS).nullable(),
  holder: z.string().trim().max(120, 'Use até 120 caracteres'),
  notes: TextSchema(DOCUMENT_NOTES_MAX),
}

export const DocumentDraftSchema = z
  .object({
    ...DocumentFields,
    issueDate: DocumentFields.issueDate.default(null),
    expiryDate: DocumentFields.expiryDate.default(null),
    reminderDays: DocumentFields.reminderDays.default(null),
    holder: DocumentFields.holder.default(''),
    notes: DocumentFields.notes.default(''),
  })
  .superRefine((draft, ctx) => {
    if (draft.issueDate && draft.expiryDate && draft.expiryDate < draft.issueDate)
      ctx.addIssue({
        code: 'custom',
        path: ['expiryDate'],
        message: 'O vencimento deve ser depois da emissão',
      })
    if (draft.reminderDays !== null && !draft.expiryDate)
      ctx.addIssue({
        code: 'custom',
        path: ['reminderDays'],
        message: 'Defina um vencimento para receber lembrete',
      })
  })
export type DocumentDraft = z.infer<typeof DocumentDraftSchema>

export const DocumentSchema = PersonalRecordBaseSchema.extend({
  ...DocumentFields,
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type Document = z.infer<typeof DocumentSchema>

export function documentSearchKey(draft: { title: string; holder: string; notes: string }): string {
  return searchKeyOf(draft.title, draft.holder, draft.notes)
}

// ---------- Coleções com schema ----------

export const FIELD_TYPES = [
  'text',
  'number',
  'date',
  'boolean',
  'enum',
  'url',
  'barcode',
  'image',
  'file',
] as const
export const FieldTypeSchema = z.enum(FIELD_TYPES)
export type FieldType = z.infer<typeof FieldTypeSchema>

export const COLLECTION_FIELDS_MAX = 20
export const ENUM_OPTIONS_MAX = 30
export const ITEMS_MAX_IMPORT = 500
export const ITEM_TEXT_MAX = 2000

export const FIELD_KEY_PATTERN = /^[a-z][a-z0-9_]{0,39}$/

export const CollectionFieldSchema = z
  .object({
    key: z
      .string()
      .regex(FIELD_KEY_PATTERN, 'Use letras minúsculas, números e _, começando por letra'),
    label: z.string().trim().min(1, 'Informe um nome').max(60, 'Use até 60 caracteres'),
    type: FieldTypeSchema,
    options: z
      .array(z.string().trim().min(1).max(60))
      .max(ENUM_OPTIONS_MAX, `Use até ${ENUM_OPTIONS_MAX} opções`)
      .default([]),
  })
  .superRefine((field, ctx) => {
    if (field.type === 'enum' && field.options.length === 0)
      ctx.addIssue({ code: 'custom', path: ['options'], message: 'Informe ao menos uma opção' })
  })
export type CollectionField = z.infer<typeof CollectionFieldSchema>

const UniqueKeys = (fields: { key: string }[], ctx: z.RefinementCtx) => {
  const seen = new Set<string>()
  for (const field of fields) {
    if (seen.has(field.key))
      ctx.addIssue({ code: 'custom', path: ['fields'], message: `Campo repetido: ${field.key}` })
    seen.add(field.key)
  }
}

export const CollectionDraftSchema = z
  .object({
    name: TitleSchema,
    description: TextSchema(2000).default(''),
    fields: z
      .array(CollectionFieldSchema)
      .max(COLLECTION_FIELDS_MAX, `Use até ${COLLECTION_FIELDS_MAX} campos por coleção`)
      .default([]),
  })
  .superRefine((draft, ctx) => UniqueKeys(draft.fields, ctx))
export type CollectionDraft = z.infer<typeof CollectionDraftSchema>

export const CollectionSchema = RecordBaseSchema.extend({
  name: TitleSchema,
  description: TextSchema(2000),
  fields: z.array(CollectionFieldSchema).max(COLLECTION_FIELDS_MAX),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
}).superRefine((collection, ctx) => UniqueKeys(collection.fields, ctx))
export type Collection = z.infer<typeof CollectionSchema>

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
export function acceptedContentTypes(type: 'image' | 'file'): readonly string[] {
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

/** Valor gravado de um campo. Sem valor = null. Tipo real é conferido por checkItemValues. */
export const ItemValueSchema = z.union([
  z.string().max(ITEM_TEXT_MAX),
  z.number().finite(),
  z.boolean(),
  z.array(AttachmentSchema).max(ATTACHMENTS_PER_FIELD_MAX),
  z.null(),
])
export type ItemValue = z.infer<typeof ItemValueSchema>
export type ItemValues = Record<string, ItemValue>

export const ItemSchema = RecordBaseSchema.extend({
  /** Sem coleção (null) é um item avulso (ADR-066). */
  collectionId: z.string().min(1).nullable(),
  title: TitleSchema,
  values: z
    .record(z.string(), ItemValueSchema)
    .refine(
      (values) => Object.keys(values).length <= COLLECTION_FIELDS_MAX,
      `Use até ${COLLECTION_FIELDS_MAX} campos por item`,
    ),
  searchKey: z.string(),
  /** Fotos do cadastro rápido. Ficam no item ao mudar de coleção (ADR-066). */
  photos: z.array(AttachmentSchema).max(ATTACHMENTS_PER_FIELD_MAX).default([]),
  deletedAt: UtcInstantSchema.nullable(),
})
export type Item = z.infer<typeof ItemSchema>

/** Texto do valor para busca. Anexos entram pelo nome do arquivo. */
function valueText(value: ItemValue): string {
  if (value === null) return ''
  if (Array.isArray(value)) return value.map((attachment) => attachment.name).join(' ')
  return String(value)
}

export function itemSearchKey(title: string, values: ItemValues): string {
  return searchKeyOf(title, ...Object.values(values).map(valueText))
}

const TRUE_WORDS = ['sim', 's', 'true', '1', 'yes', 'y']
const FALSE_WORDS = ['nao', 'não', 'n', 'false', '0', 'no']
const URL_PATTERN = /^https?:\/\/[^\s/?#]+[^\s]*$/

export interface ItemValueCheck {
  values: ItemValues
  /** Mensagem por chave de campo. Vazio quando tudo está válido. */
  errors: Record<string, string>
}

/**
 * Confere os valores de um item contra o schema da coleção e devolve a forma gravável.
 * Campos vazios viram null. Chaves que não são campos da coleção são ignoradas.
 * Usado no formulário, na importação e na exportação: uma só regra de tipo.
 */
export function checkItemValues(
  fields: CollectionField[],
  raw: Record<string, unknown>,
): ItemValueCheck {
  const values: ItemValues = {}
  const errors: Record<string, string> = {}
  for (const field of fields) {
    const input = raw[field.key]
    const empty =
      input === undefined || input === null || (typeof input === 'string' && input.trim() === '')
    if (empty) {
      values[field.key] = null
      continue
    }
    const text = typeof input === 'string' ? input.trim() : input
    switch (field.type) {
      case 'text': {
        const value = String(text)
        if (value.length > ITEM_TEXT_MAX) errors[field.key] = `Use até ${ITEM_TEXT_MAX} caracteres`
        else values[field.key] = value
        break
      }
      case 'number': {
        const number = typeof text === 'number' ? text : Number(String(text).replace(',', '.'))
        if (Number.isFinite(number)) values[field.key] = number
        else errors[field.key] = 'Informe um número'
        break
      }
      case 'date': {
        const parsed = CivilDateSchema.safeParse(String(text))
        if (parsed.success) values[field.key] = parsed.data
        else errors[field.key] = 'Use a data no formato AAAA-MM-DD'
        break
      }
      case 'boolean': {
        if (typeof text === 'boolean') values[field.key] = text
        else if (TRUE_WORDS.includes(String(text).toLowerCase())) values[field.key] = true
        else if (FALSE_WORDS.includes(String(text).toLowerCase())) values[field.key] = false
        else errors[field.key] = 'Use sim ou não'
        break
      }
      case 'enum': {
        const value = String(text)
        if (field.options.includes(value)) values[field.key] = value
        else errors[field.key] = `Escolha uma das opções: ${field.options.join(', ')}`
        break
      }
      case 'barcode': {
        const code = normalizeBarcode(String(text))
        if (isValidBarcode(code)) values[field.key] = code
        else errors[field.key] = 'Use um código EAN-8, UPC-A ou EAN-13 (ISBN-13) válido'
        break
      }
      case 'url': {
        const value = String(text)
        if (value.length <= ITEM_TEXT_MAX && URL_PATTERN.test(value)) values[field.key] = value
        else errors[field.key] = 'Use um endereço começando por http:// ou https://'
        break
      }
      case 'image':
      case 'file': {
        const parsed = z.array(AttachmentSchema).max(ATTACHMENTS_PER_FIELD_MAX).safeParse(input)
        if (!parsed.success) {
          errors[field.key] = 'Anexo inválido. Envie o arquivo de novo.'
        } else if (parsed.data.length === 0) {
          values[field.key] = null
        } else {
          const accepted = acceptedContentTypes(field.type)
          const wrong = parsed.data.find((attachment) => !accepted.includes(attachment.contentType))
          if (wrong) errors[field.key] = `Formato não aceito: ${wrong.name}`
          else values[field.key] = parsed.data
        }
        break
      }
    }
  }
  return { values, errors }
}
