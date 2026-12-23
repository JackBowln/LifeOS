import { describe, expect, it } from 'vitest'
import type { CollectionField } from '@lifeos/contracts'
import { discValues, suggestionValues } from './suggestion-fields'
import type { CatalogSuggestion } from './openlibrary'

const SUGGESTION: CatalogSuggestion = {
  isbn: '9780306406157',
  title: 'Fundamentos de Teste',
  authors: ['Ana Silva', 'Bruno Lima'],
  publishers: ['Editora X', 'Outra'],
  year: 2001,
  pages: 320,
  source: 'Open Library',
}

describe('sugestão para campos da coleção', () => {
  it('preenche os campos reconhecidos pelo nome, sem acento e sem caixa', () => {
    const fields: CollectionField[] = [
      { key: 'autor', label: 'Autor', type: 'text', options: [] },
      { key: 'editora', label: 'Editora', type: 'text', options: [] },
      { key: 'ano', label: 'Ano', type: 'number', options: [] },
      { key: 'paginas', label: 'Páginas', type: 'number', options: [] },
      { key: 'codigo', label: 'Código de barras', type: 'barcode', options: [] },
      { key: 'nota', label: 'Minha nota', type: 'text', options: [] },
    ]
    expect(suggestionValues(fields, SUGGESTION)).toEqual({
      autor: 'Ana Silva, Bruno Lima',
      editora: 'Editora X',
      ano: '2001',
      paginas: '320',
      codigo: '9780306406157',
    })
  })

  it('campo sem dado na sugestão fica de fora', () => {
    const fields: CollectionField[] = [{ key: 'ano', label: 'Ano', type: 'number', options: [] }]
    expect(suggestionValues(fields, { ...SUGGESTION, year: null })).toEqual({})
  })
})

describe('disco do Discogs para campos da coleção', () => {
  it('preenche os campos reconhecidos e não força valor fora da lista', () => {
    const field = (key: string, label: string, options?: string[]): CollectionField => ({
      key,
      label,
      type: options ? 'enum' : 'text',
      options: options ?? [],
    })
    const fields = [
      field('artista', 'Artista'),
      field('selo', 'Gravadora'),
      field('catalogo', 'Número de catálogo'),
      field('pais', 'País'),
      field('formato', 'Formato', ['LP', 'CD']),
      field('genero', 'Gênero', ['Rock', 'Jazz']),
      field('estado', 'Estado do disco'),
    ]
    expect(
      discValues(fields, {
        id: 1,
        title: 'Disco',
        artist: 'Banda',
        year: null,
        label: 'Selo A',
        catalogNumber: 'AB 1',
        country: 'Brazil',
        formats: ['Vinyl', 'LP'],
        genres: ['Rock'],
        styles: [],
      }),
    ).toEqual({
      artista: 'Banda',
      selo: 'Selo A',
      catalogo: 'AB 1',
      pais: 'Brazil',
      genero: 'Rock',
    })
  })
})
