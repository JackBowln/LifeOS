import { describe, expect, it } from 'vitest'
import type { CollectionField } from '@lifeos/contracts'
import { suggestionValues } from './suggestion-fields'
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
