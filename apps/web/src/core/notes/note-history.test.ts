import { describe, expect, it } from 'vitest'
import { keepsVersion } from './note-history'

describe('histórico de notas', () => {
  const saved = { updatedAt: '2026-12-22T10:09:55.000Z', updatedBy: 'ana' }

  it.each([
    ['ana', '2026-12-22T10:09:59.000Z', false],
    ['ana', '2026-12-22T10:10:00.000Z', true],
    ['ana', '2026-12-23T10:09:55.000Z', true],
    ['bruno', '2026-12-22T10:09:59.000Z', true],
  ])('%s grava às %s: guarda a anterior? %s', (uid, now, expected) => {
    expect(keepsVersion(saved, uid, now)).toBe(expected)
  })
})
