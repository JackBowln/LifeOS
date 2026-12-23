import { searchKeyOf, type CollectionField, type DiscogsRelease } from '@lifeos/contracts'
import type { CatalogSuggestion } from './openlibrary'

/**
 * Leva uma sugestão de catálogo para os campos de uma coleção (ADR-044). Só preenche campos cujo
 * nome é conhecido (ex.: "Autor", "Editora", "Ano", "Páginas", "Código de barras"). Campos que não
 * casam ficam em branco para a pessoa preencher.
 */
type Sources<T> = Record<string, (source: T) => string | null>

const BOOK_SOURCES: Sources<CatalogSuggestion> = {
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

const DISC_SOURCES: Sources<DiscogsRelease> = {
  artista: (r) => r.artist,
  artistas: (r) => r.artist,
  banda: (r) => r.artist,
  gravadora: (r) => r.label,
  selo: (r) => r.label,
  ano: (r) => (r.year === null ? null : String(r.year)),
  catalogo: (r) => r.catalogNumber,
  'numero de catalogo': (r) => r.catalogNumber,
  pais: (r) => r.country,
  formato: (r) => joinOrNull(r.formats),
  genero: (r) => joinOrNull(r.genres),
  estilo: (r) => joinOrNull(r.styles),
}

/** Valores de texto por chave de campo, só para os campos que casam com uma fonte conhecida. */
function valuesFor<T>(fields: CollectionField[], sources: Sources<T>, from: T) {
  const values: Record<string, string> = {}
  for (const field of fields) {
    const value = sources[searchKeyOf(field.label)]?.(from)
    // Lista só aceita as próprias opções: um valor de fora impediria salvar o item.
    if (value && (field.type !== 'enum' || field.options.includes(value))) values[field.key] = value
  }
  return values
}

export const suggestionValues = (fields: CollectionField[], suggestion: CatalogSuggestion) =>
  valuesFor(fields, BOOK_SOURCES, suggestion)

export const discValues = (fields: CollectionField[], release: DiscogsRelease) =>
  valuesFor(fields, DISC_SOURCES, release)
