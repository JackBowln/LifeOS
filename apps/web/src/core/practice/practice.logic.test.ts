import { describe, expect, it } from 'vitest'
import type { PracticeSession } from '@lifeos/contracts'
import { minutesInWindow, progressOf, progressText, sessionsOf } from './practice.logic'

function session(
  overrides: Partial<PracticeSession> & { id: string; itemId: string },
): PracticeSession {
  return {
    ownerId: 'alice',
    state: 'active',
    createdBy: 'alice',
    updatedBy: 'alice',
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    version: 0,
    schemaVersion: 1,
    date: '2026-12-10',
    minutes: 30,
    pages: null,
    note: '',
    searchKey: '',
    deletedAt: null,
    ...overrides,
  } as PracticeSession
}

const BOOK = { kind: 'leitura' as const, totalPages: 200 }
const GUITAR = { kind: 'violao' as const, totalPages: null }

describe('progressOf', () => {
  it('leitura soma páginas e calcula o percentual do livro', () => {
    const list = [
      session({ id: 'a', itemId: 'b', pages: 50, minutes: 40 }),
      session({ id: 'b', itemId: 'b', pages: 30, minutes: 20 }),
    ]
    expect(progressOf(BOOK, list)).toEqual({
      sessions: 2,
      minutes: 60,
      pages: 80,
      percent: 40,
      done: false,
    })
  })

  it('o percentual não passa de 100 e o livro conta como concluído', () => {
    const list = [session({ id: 'a', itemId: 'b', pages: 250 })]
    expect(progressOf(BOOK, list)).toMatchObject({ percent: 100, done: true })
  })

  it('violão não tem percentual: vale o tempo e o número de sessões', () => {
    const list = [
      session({ id: 'a', itemId: 'g', minutes: 25 }),
      session({ id: 'b', itemId: 'g', minutes: 35 }),
    ]
    expect(progressOf(GUITAR, list)).toEqual({
      sessions: 2,
      minutes: 60,
      pages: 0,
      percent: null,
      done: false,
    })
  })

  it('sem sessões, o progresso é zero', () => {
    expect(progressOf(BOOK, [])).toMatchObject({ sessions: 0, pages: 0, percent: 0 })
  })
})

describe('minutesInWindow', () => {
  const list = [
    session({ id: 'hoje', itemId: 'g', date: '2026-12-18', minutes: 30 }),
    session({ id: 'seis-dias', itemId: 'g', date: '2026-12-12', minutes: 20 }),
    session({ id: 'oito-dias', itemId: 'g', date: '2026-12-10', minutes: 99 }),
    session({ id: 'futuro', itemId: 'g', date: '2026-12-19', minutes: 99 }),
  ]

  it('soma os últimos sete dias, incluindo hoje, e ignora o que passou ou está no futuro', () => {
    expect(minutesInWindow(list, '2026-12-18')).toBe(50)
  })

  it('a janela é configurável', () => {
    expect(minutesInWindow(list, '2026-12-18', 1)).toBe(30)
  })
})

describe('progressText e sessionsOf', () => {
  it('descreve o progresso de cada tipo', () => {
    expect(
      progressText(BOOK, progressOf(BOOK, [session({ id: 'a', itemId: 'b', pages: 50 })])),
    ).toBe('50 de 200 páginas (25%)')
    expect(
      progressText(
        { kind: 'leitura', totalPages: null },
        progressOf({ kind: 'leitura', totalPages: null }, [
          session({ id: 'a', itemId: 'b', pages: 7 }),
        ]),
      ),
    ).toBe('7 páginas lidas')
    expect(
      progressText(GUITAR, progressOf(GUITAR, [session({ id: 'a', itemId: 'g', minutes: 30 })])),
    ).toBe('30 min em 1 sessão')
  })

  it('filtra as sessões de um item', () => {
    const list = [session({ id: 'a', itemId: 'x' }), session({ id: 'b', itemId: 'y' })]
    expect(sessionsOf(list, 'x').map((item) => item.id)).toEqual(['a'])
  })
})
