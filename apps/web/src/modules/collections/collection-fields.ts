import {
  searchKeyOf,
  type Attachment,
  type CollectionField,
  type FieldType,
  type Item,
} from '@lifeos/contracts'
import { dateText } from '@/shared/lib/format'

/** Campos de uma coleção (ADR-041): do que a pessoa digita ao schema, e do valor ao texto de tela. */

export const TYPE_LABEL: Record<FieldType, string> = {
  text: 'Texto',
  number: 'Número',
  date: 'Data',
  boolean: 'Sim ou não',
  enum: 'Lista de opções',
  url: 'Link',
  barcode: 'Código de barras (EAN ou ISBN)',
  image: 'Imagem',
  file: 'Arquivo',
}

export interface FieldDraft {
  label: string
  type: FieldType
  options: string
}

export const emptyField = (): FieldDraft => ({ label: '', type: 'text', options: '' })

/** Chave estável derivada do rótulo: minúsculas, sem acento, começando por letra. */
function keyFrom(label: string, taken: string[]): string {
  let base = searchKeyOf(label)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  if (!/^[a-z]/.test(base)) base = `campo_${base}`
  base = base.slice(0, 36) || 'campo'
  let key = base
  for (let n = 2; taken.includes(key); n += 1) key = `${base}_${n}`
  return key
}

export function fieldFrom(draft: FieldDraft, taken: string[]): CollectionField {
  return {
    key: keyFrom(draft.label, taken),
    label: draft.label.trim(),
    type: draft.type,
    options:
      draft.type === 'enum'
        ? draft.options
            .split(',')
            .map((option) => option.trim())
            .filter(Boolean)
        : [],
  }
}

export function fieldsFrom(drafts: FieldDraft[]): CollectionField[] {
  const fields: CollectionField[] = []
  for (const draft of drafts) {
    if (draft.label.trim() === '') continue
    fields.push(
      fieldFrom(
        draft,
        fields.map((field) => field.key),
      ),
    )
  }
  return fields
}

export function isAttachmentField(field: CollectionField): boolean {
  return field.type === 'image' || field.type === 'file'
}

export function attachmentList(value: unknown): Attachment[] {
  return Array.isArray(value) ? (value as Attachment[]) : []
}

/** Valor de tela de um campo: booleanos viram sim/não, anexos viram os nomes, vazio vira texto vazio. */
export function textOf(field: CollectionField, value: unknown): string {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value))
    return attachmentList(value)
      .map((item) => item.name)
      .join(', ')
  if (field.type === 'boolean') return value ? 'sim' : 'não'
  return String(value)
}

/** Igual a `textOf`, com a data como se lê. `textOf` também preenche o formulário, que pede ISO. */
export function shownText(field: CollectionField, value: unknown): string {
  const text = textOf(field, value)
  return field.type === 'date' ? dateText(text) : text
}

/** Primeira foto avulsa e a primeira imagem de cada campo Imagem. */
export function thumbsOf(item: Item, fields: CollectionField[]): Attachment[] {
  const fromFields = fields
    .filter((field) => field.type === 'image')
    .flatMap((field) => attachmentList(item.values[field.key]).slice(0, 1))
  return [...item.photos.slice(0, 1), ...fromFields]
}
