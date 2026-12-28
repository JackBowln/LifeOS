import { describe, expect, it } from 'vitest'
import { RecordLinkSchema, linkPair, type LinkEnd } from './links'

const task: LinkEnd = { kind: 'tasks', id: 't1' }
const note: LinkEnd = { kind: 'notes', id: 'n1' }

describe('vínculos entre módulos', () => {
  it('o mesmo par dá o mesmo vínculo, venha de que lado vier', () => {
    expect(linkPair(task, note)).toEqual(linkPair(note, task))
    expect(linkPair(task, note).id).toBe('notes_n1__tasks_t1')
  })

  it('recusa pontas do mesmo tipo, tipo desconhecido e id com barra', () => {
    const now = '2026-12-27T10:00:00.000Z'
    const link = (a: unknown, b: unknown) =>
      RecordLinkSchema.safeParse({
        id: 'x',
        workspaceId: 'w',
        createdBy: 'u',
        updatedBy: 'u',
        createdAt: now,
        updatedAt: now,
        version: 0,
        schemaVersion: 1,
        a,
        b,
      }).success
    expect(link(note, task)).toBe(true)
    expect(link(task, task)).toBe(false)
    expect(link({ kind: 'documents', id: 'd1' }, task)).toBe(false)
    expect(link({ kind: 'notes', id: 'n1/history/1' }, task)).toBe(false)
  })
})
