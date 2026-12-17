import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearCatalogCache,
  lookupBook,
  openLibraryUrl,
  parseOpenLibrary,
  yearOf,
} from './openlibrary'

const ISBN = '9780306406157'
const NOW = new Date('2026-12-17T10:00:00.000Z')

const BOOK = {
  [`ISBN:${ISBN}`]: {
    title: 'Fundamentos de Teste',
    authors: [{ name: 'Ana Silva' }, { name: 'Bruno Lima' }],
    publishers: [{ name: 'Editora X' }],
    publish_date: 'March 2001',
    number_of_pages: 320,
  },
}

function fakeFetch(body: unknown, init: { ok?: boolean; reject?: boolean } = {}): typeof fetch {
  return (async () => {
    if (init.reject) throw new TypeError('Failed to fetch')
    return {
      ok: init.ok ?? true,
      json: async () => body,
    } as Response
  }) as typeof fetch
}

beforeEach(() => clearCatalogCache())

describe('Open Library', () => {
  it('monta a consulta só com o ISBN', () => {
    const url = openLibraryUrl(ISBN)
    expect(url).toBe(
      `https://openlibrary.org/api/books?bibkeys=ISBN%3A${ISBN}&format=json&jscmd=data`,
    )
  })

  it('converte a resposta em sugestão com autores, editora, ano e páginas', () => {
    expect(parseOpenLibrary(BOOK, ISBN, NOW)).toEqual({
      isbn: ISBN,
      title: 'Fundamentos de Teste',
      authors: ['Ana Silva', 'Bruno Lima'],
      publishers: ['Editora X'],
      year: 2001,
      pages: 320,
      source: 'Open Library',
    })
  })

  it('resposta vazia, sem título ou fora do formato não vira sugestão', () => {
    expect(parseOpenLibrary({}, ISBN, NOW)).toBeNull()
    expect(parseOpenLibrary({ [`ISBN:${ISBN}`]: { authors: [] } }, ISBN, NOW)).toBeNull()
    expect(
      parseOpenLibrary({ [`ISBN:${ISBN}`]: { title: 'x', number_of_pages: -3 } }, ISBN, NOW),
    ).toBeNull()
    expect(parseOpenLibrary(null, ISBN, NOW)).toBeNull()
  })

  it('ano vem do primeiro número plausível; ano futuro distante é descartado', () => {
    expect(yearOf('2001', NOW)).toBe(2001)
    expect(yearOf('Sept 1999', NOW)).toBe(1999)
    expect(yearOf('2090', NOW)).toBeNull()
    expect(yearOf(undefined, NOW)).toBeNull()
  })

  it('código inválido não chega a consultar a rede', async () => {
    let called = false
    const result = await lookupBook('9780306406158', (async () => {
      called = true
      return {} as Response
    }) as typeof fetch)
    expect(result).toEqual({ ok: false, reason: 'invalid' })
    expect(called).toBe(false)
  })

  it('encontra o livro, guarda em cache e não consulta de novo', async () => {
    let calls = 0
    const counting = (async () => {
      calls += 1
      return { ok: true, json: async () => BOOK } as Response
    }) as typeof fetch
    const first = await lookupBook(ISBN, counting)
    const second = await lookupBook(ISBN, counting)
    expect(first.ok && first.suggestion.title).toBe('Fundamentos de Teste')
    expect(second.ok).toBe(true)
    expect(calls).toBe(1)
  })

  it('"não encontrado" e falha de rede são resultados distintos', async () => {
    expect(await lookupBook(ISBN, fakeFetch({}))).toEqual({ ok: false, reason: 'not-found' })
    clearCatalogCache()
    expect(await lookupBook(ISBN, fakeFetch({}, { reject: true }))).toEqual({
      ok: false,
      reason: 'network',
    })
    clearCatalogCache()
    expect(await lookupBook(ISBN, fakeFetch({}, { ok: false }))).toEqual({
      ok: false,
      reason: 'network',
    })
  })

  it('falha de rede não fica em cache: a próxima tentativa consulta de novo', async () => {
    await lookupBook(ISBN, fakeFetch({}, { reject: true }))
    const result = await lookupBook(ISBN, fakeFetch(BOOK))
    expect(result.ok).toBe(true)
  })
})
