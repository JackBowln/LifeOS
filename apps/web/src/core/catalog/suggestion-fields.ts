import { searchKeyOf, type CollectionField } from '@lifeos/contracts'
import type { CatalogSuggestion } from './openlibrary'

/**
 * Leva uma sugestão de catálogo para os campos de uma coleção (ADR-044). Só preenche campos cujo
 * nome é conhecido (ex.: "Autor", "Editora", "Ano", "Páginas", "Código de barras"). Campos que não
 * casam ficam em branco para a pessoa preencher.
 */
const LABEL_SOURCES: Record<string, (s: CatalogSuggestion) => string | null> = {
  autor: (s) => joinOrNull(s.authors),
  autores: (s) => joinOrNull(s.authors),
  artista: (s) => joinOrNull(s.authors),
  editora: (s) => s.publishers[0] ?? null,
  ano: (s) => (s.year === null ? null : String(s.year)),
  paginas: (s) => (s.pages === null ? null : String(s.pages)),
  'codigo de barras': (s) => s.isbn,
  isbn: (s) => s.isbn,
}

function joinOrNull(values: string[]): string | null {
  return values.length > 0 ? values.join(', ') : null
}

/** Valores de texto por chave de campo, só para os campos que casam com uma fonte conhecida. */
export function suggestionValues(
  fields: CollectionField[],
  suggestion: CatalogSuggestion,
): Record<string, string> {
  const values: Record<string, string> = {}
  for (const field of fields) {
    const source = LABEL_SOURCES[searchKeyOf(field.label)]
    const value = source?.(suggestion)
    if (value) values[field.key] = value
  }
  return values
}
