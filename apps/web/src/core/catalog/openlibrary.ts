import { z } from 'zod'
import { isValidBarcode, normalizeBarcode } from '@lifeos/contracts'

/**
 * Consulta de livros no Open Library por ISBN (ADR-044). Não exige chave. Só o ISBN é enviado:
 * nenhum dado da conta ou de outros registros sai do app. O resultado é uma sugestão: a tela
 * mostra antes de gravar, e nada é salvo sem confirmação.
 */

export const OPEN_LIBRARY_HOST = 'https://openlibrary.org'
export const LOOKUP_TIMEOUT_MS = 8000

export interface CatalogSuggestion {
  isbn: string
  title: string
  authors: string[]
  publishers: string[]
  year: number | null
  pages: number | null
  source: 'Open Library'
}

export type LookupResult =
  | { ok: true; suggestion: CatalogSuggestion }
  | { ok: false; reason: 'invalid' | 'not-found' | 'network' }

const NamedSchema = z.object({ name: z.string().trim().min(1).max(200) })

/** Resposta de api/books?jscmd=data. Campos ausentes são normais; o que chega fora do formato é ignorado. */
const BookSchema = z.object({
  title: z.string().trim().min(1).max(300),
  authors: z.array(NamedSchema).max(20).optional(),
  publishers: z.array(NamedSchema).max(20).optional(),
  publish_date: z.string().max(60).optional(),
  number_of_pages: z.number().int().positive().max(100_000).optional(),
})

export function openLibraryUrl(isbn: string): string {
  const params = new URLSearchParams({
    bibkeys: `ISBN:${isbn}`,
    format: 'json',
    jscmd: 'data',
  })
  return `${OPEN_LIBRARY_HOST}/api/books?${params.toString()}`
}

/** Primeiro ano de quatro dígitos plausível em uma data de publicação ("March 2001", "2001"...). */
export function yearOf(publishDate: string | undefined, now = new Date()): number | null {
  const match = publishDate?.match(/\b(1[0-9]{3}|20[0-9]{2})\b/)
  if (!match) return null
  const year = Number(match[1])
  return year <= now.getFullYear() + 1 ? year : null
}

/** Converte a resposta do Open Library em sugestão. Retorna null quando não há livro para o ISBN. */
export function parseOpenLibrary(
  json: unknown,
  isbn: string,
  now = new Date(),
): CatalogSuggestion | null {
  if (!json || typeof json !== 'object') return null
  const entry = (json as Record<string, unknown>)[`ISBN:${isbn}`]
  const parsed = BookSchema.safeParse(entry)
  if (!parsed.success) return null
  const book = parsed.data
  return {
    isbn,
    title: book.title,
    authors: (book.authors ?? []).map((author) => author.name),
    publishers: (book.publishers ?? []).map((publisher) => publisher.name),
    year: yearOf(book.publish_date, now),
    pages: book.number_of_pages ?? null,
    source: 'Open Library',
  }
}

const cache = new Map<string, CatalogSuggestion | null>()

/** Limpa o cache de consultas (usado em testes e ao trocar de conta). */
export function clearCatalogCache(): void {
  cache.clear()
}

/**
 * Busca um livro pelo código. Respostas (inclusive "não encontrado") ficam em cache de memória
 * para a sessão. Falha de rede ou tempo esgotado não entra no cache.
 */
export async function lookupBook(
  input: string,
  fetchImpl: typeof fetch = fetch,
): Promise<LookupResult> {
  const isbn = normalizeBarcode(input)
  if (!isValidBarcode(isbn)) return { ok: false, reason: 'invalid' }

  if (cache.has(isbn)) {
    const cached = cache.get(isbn) ?? null
    return cached ? { ok: true, suggestion: cached } : { ok: false, reason: 'not-found' }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS)
  try {
    const response = await fetchImpl(openLibraryUrl(isbn), {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) return { ok: false, reason: 'network' }
    const suggestion = parseOpenLibrary(await response.json(), isbn)
    cache.set(isbn, suggestion)
    return suggestion ? { ok: true, suggestion } : { ok: false, reason: 'not-found' }
  } catch {
    return { ok: false, reason: 'network' }
  } finally {
    clearTimeout(timer)
  }
}
