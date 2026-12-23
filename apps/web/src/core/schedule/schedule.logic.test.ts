import { describe, expect, it } from 'vitest'
import type { ScheduleEntry } from '@lifeos/contracts'
import { peopleOn, periodsOf } from './schedule.logic'

function entry(createdBy: string, changes: Partial<ScheduleEntry> = {}): ScheduleEntry {
  return {
    id: `${createdBy}-${changes.startDate ?? ''}`,
    workspaceId: 'ws1',
    state: 'active',
    createdBy,
    updatedBy: createdBy,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    version: 0,
    schemaVersion: 1,
    kind: 'folga',
    startDate: '2026-12-21',
    endDate: '2026-12-25',
    personName: createdBy,
    note: '',
    searchKey: '',
    deletedAt: null,
    ...changes,
  }
}

const kinds = (entries: ScheduleEntry[], date: string) =>
  peopleOn(entries, date).map((person) => `${person.name}:${person.kind}`)

describe('quem está de folga', () => {
  it('inclui o primeiro e o último dia, e só eles', () => {
    const list = [entry('ana')]
    expect(kinds(list, '2026-12-20')).toEqual([])
    expect(kinds(list, '2026-12-21')).toEqual(['ana:folga'])
    expect(kinds(list, '2026-12-25')).toEqual(['ana:folga'])
    expect(kinds(list, '2026-12-26')).toEqual([])
  })

  it('usa o período mais curto quando dois da mesma pessoa cobrem o dia', () => {
    const work = entry('ana', { kind: 'trabalho', updatedAt: '2026-12-09T10:00:00.000Z' })
    const off = entry('ana', { startDate: '2026-12-23', endDate: '2026-12-23' })
    for (const list of [
      [work, off],
      [off, work],
    ]) {
      expect(kinds(list, '2026-12-22')).toEqual(['ana:trabalho'])
      expect(kinds(list, '2026-12-23')).toEqual(['ana:folga'])
    }
  })

  it('no empate vale o alterado por último', () => {
    const list = [
      entry('ana'),
      entry('ana', { kind: 'trabalho', updatedAt: '2026-12-02T10:00:00.000Z' }),
    ]
    expect(kinds(list, '2026-12-21')).toEqual(['ana:trabalho'])
  })

  it('separa pessoas de mesmo nome e usa o nome mais recente de cada uma', () => {
    const list = [
      entry('u2', { personName: 'Ana' }),
      entry('u1', { personName: 'Antiga' }),
      entry('u1', {
        personName: 'Ana',
        startDate: '2027-01-01',
        endDate: '2027-01-01',
        updatedAt: '2026-12-03T10:00:00.000Z',
      }),
    ]
    expect(peopleOn(list, '2026-12-21').map((person) => [person.uid, person.name])).toEqual([
      ['u1', 'Ana'],
      ['u2', 'Ana'],
    ])
  })
})

it('periodsOf traz só os da pessoa e separa os passados', () => {
  const past = entry('ana', { startDate: '2026-11-01', endDate: '2026-11-02' })
  const next = entry('ana', { startDate: '2027-01-01', endDate: '2027-01-02' })
  const now = entry('ana')
  const result = periodsOf([next, past, entry('bia'), now], 'ana', '2026-12-25')
  expect(result).toEqual({ upcoming: [now, next], past: [past] })
  expect(periodsOf([now], null, '2026-12-25').upcoming).toEqual([])
})
