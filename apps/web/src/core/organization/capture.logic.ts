import {
  isValidBarcode,
  normalizeBarcode,
  searchKeyOf,
  type Attachment,
  type Collection,
  type Item,
} from '@lifeos/contracts'
import { hashDistance } from '@/core/attachments/image-hash'

/** Ajuda do cadastro (ADR-112): só avisa e sugere. Nada aqui grava ou mescla. */

/** Bits diferentes, de 64, até onde duas fotos ainda contam como parecidas. */
export const SIMILAR_MAX_BITS = 8

export interface Duplicate {
  item: Item
  reason: 'code' | 'image'
}

/** UPC-A é o EAN-13 sem o zero da frente: o mesmo produto pode ter sido lido dos dois jeitos. */
function codeKey(input: string): string | null {
  if (!isValidBarcode(input)) return null
  const code = normalizeBarcode(input)
  return code.length === 12 ? `0${code}` : code
}

function codesOf(item: Item, collection: Collection | undefined): string[] {
  return (collection?.fields ?? [])
    .filter((field) => field.type === 'barcode')
    .flatMap((field) => codeKey(String(item.values[field.key] ?? '')) ?? [])
}

function hashesOf(item: Item): string[] {
  const inFields = Object.values(item.values).flatMap((value) =>
    Array.isArray(value) ? (value as Attachment[]) : [],
  )
  return [...item.photos, ...inFields].flatMap((file) => file.imageHash ?? [])
}

/** Itens ativos com o mesmo código ou com foto parecida. O código vem primeiro: é o sinal mais forte. */
export function findDuplicates(
  input: { code: string; hashes: string[]; exceptId?: string | null },
  items: Item[],
  collections: Collection[],
): Duplicate[] {
  const code = codeKey(input.code)
  const byId = new Map(collections.map((entry) => [entry.id, entry]))
  const byCode: Duplicate[] = []
  const byImage: Duplicate[] = []
  for (const item of items) {
    if (item.state !== 'active' || item.id === input.exceptId) continue
    if (code && codesOf(item, byId.get(item.collectionId ?? '')).includes(code))
      byCode.push({ item, reason: 'code' })
    else if (
      hashesOf(item).some((hash) =>
        input.hashes.some((own) => hashDistance(own, hash) <= SIMILAR_MAX_BITS),
      )
    )
      byImage.push({ item, reason: 'image' })
  }
  return [...byCode, ...byImage]
}

export interface DestinationSuggestion {
  collection: Collection
  reason: string
}

function wordsOf(text: string): string[] {
  return searchKeyOf(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 4)
}

/** A única opção com a maior contagem. Empate ou nada encontrado não vira sugestão. */
function best(options: { collection: Collection; count: number }[]) {
  const [first, second] = options
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count)
  return first && first.count !== second?.count ? first : null
}

/** Coleção provável, com o motivo dito na tela. Sem sinal claro, nenhuma. */
export function suggestDestination(
  input: { title: string; code: string; duplicates: Duplicate[] },
  items: Item[],
  collections: Collection[],
): DestinationSuggestion | null {
  const active = collections.filter((entry) => entry.state === 'active')
  const itemsOf = (collection: Collection) =>
    items.filter((item) => item.state === 'active' && item.collectionId === collection.id)

  for (const { item } of input.duplicates) {
    const collection = active.find((entry) => entry.id === item.collectionId)
    if (collection) return { collection, reason: 'um item parecido já está nela' }
  }

  // "Livro de receitas" casa com "Livros": compara sem o plural.
  const titleWords = wordsOf(input.title)
  const singular = (word: string) => word.replace(/s$/, '')
  const named = best(
    active.map((collection) => ({
      collection,
      count: wordsOf(collection.name).filter((word) =>
        titleWords.some((other) => singular(other) === singular(word)),
      ).length,
    })),
  )
  if (named) return { collection: named.collection, reason: 'o nome dela está no título' }

  if (codeKey(input.code)) {
    const withCode = active.filter((entry) =>
      entry.fields.some((field) => field.type === 'barcode'),
    )
    const [only] = withCode
    if (only && withCode.length === 1)
      return { collection: only, reason: 'só ela tem campo de código de barras' }
  }

  const alike = best(
    active.map((collection) => ({
      collection,
      count: itemsOf(collection).filter((item) => {
        const itemWords = new Set(wordsOf(item.title))
        return titleWords.some((word) => itemWords.has(word))
      }).length,
    })),
  )
  return alike
    ? { collection: alike.collection, reason: 'há itens nela com palavras deste título' }
    : null
}
