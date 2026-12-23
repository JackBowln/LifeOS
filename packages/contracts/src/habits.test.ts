import { describe, expect, it } from 'vitest'
import {
  CheckinDraftSchema,
  HabitCheckinSchema,
  HabitDraftSchema,
  HabitSchema,
  checkinIdOf,
  habitSearchKey,
} from './index'

describe('HabitDraftSchema', () => {
  it('rotina e lembrete são opcionais; horário inválido é recusado', () => {
    const base = { name: 'Ler', kind: 'binary', weekdays: [1] }
    expect(HabitDraftSchema.parse(base)).toMatchObject({ routine: null, reminderTime: null })
    expect(HabitDraftSchema.safeParse({ ...base, reminderTime: '23:59' }).success).toBe(true)
    expect(HabitDraftSchema.safeParse({ ...base, reminderTime: '24:00' }).success).toBe(false)
    expect(HabitDraftSchema.safeParse({ ...base, routine: 'tarde' }).success).toBe(false)
  })

  it('aceita um hábito numérico com dias escolhidos e normaliza a ordem', () => {
    const draft = HabitDraftSchema.parse({
      name: '  Ler  ',
      kind: 'numeric',
      unit: 'páginas',
      target: 10,
      weekdays: [5, 1, 1, 3],
    })
    expect(draft.name).toBe('Ler')
    expect(draft.weekdays).toEqual([1, 3, 5])
    expect(draft.target).toBe(10)
  })

  it('fixa a meta de hábitos binários em 1, mesmo que outra seja enviada', () => {
    const draft = HabitDraftSchema.parse({
      name: 'Meditar',
      kind: 'binary',
      target: 20,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
    })
    expect(draft.target).toBe(1)
  })

  it('exige nome, pelo menos um dia e meta positiva', () => {
    expect(HabitDraftSchema.safeParse({ name: ' ', kind: 'binary', weekdays: [1] }).success).toBe(
      false,
    )
    expect(
      HabitDraftSchema.safeParse({ name: 'Correr', kind: 'duration', weekdays: [] }).success,
    ).toBe(false)
    expect(
      HabitDraftSchema.safeParse({ name: 'Correr', kind: 'duration', target: 0, weekdays: [1] })
        .success,
    ).toBe(false)
  })

  it('rejeita dias fora de 0 a 6 e tipos desconhecidos', () => {
    expect(HabitDraftSchema.safeParse({ name: 'X', kind: 'binary', weekdays: [7] }).success).toBe(
      false,
    )
    expect(HabitDraftSchema.safeParse({ name: 'X', kind: 'weekly', weekdays: [1] }).success).toBe(
      false,
    )
  })
})

describe('habitSearchKey', () => {
  it('inclui nome e unidade, sem acento e sem maiúsculas', () => {
    expect(habitSearchKey({ name: 'Ler Livros', unit: 'Páginas' })).toBe('ler livros paginas')
  })
})

describe('HabitSchema', () => {
  it('valida um registro completo do Firestore', () => {
    const record = {
      id: 'h1',
      ownerId: 'u1',
      state: 'active',
      createdBy: 'u1',
      updatedBy: 'u1',
      createdAt: '2026-12-17T10:00:00.000Z',
      updatedAt: '2026-12-17T10:00:00.000Z',
      version: 0,
      schemaVersion: 1,
      name: 'Ler',
      kind: 'numeric',
      unit: 'páginas',
      target: 10,
      weekdays: [1, 2],
      searchKey: 'ler paginas',
      deletedAt: null,
    }
    expect(HabitSchema.safeParse(record).success).toBe(true)
    expect(HabitSchema.safeParse({ ...record, kind: 'weekly' }).success).toBe(false)
  })
})

describe('check-ins', () => {
  it('usa identificador determinístico por hábito e dia', () => {
    expect(checkinIdOf('h1', '2026-12-17')).toBe('h1_2026-12-17')
  })

  it('aceita check-in feito e pausa, com valor zero para pausa', () => {
    const base = {
      id: 'h1_2026-12-17',
      ownerId: 'u1',
      habitId: 'h1',
      date: '2026-12-17',
      value: 1,
      schemaVersion: 1,
      updatedAt: '2026-12-17T10:00:00.000Z',
      updatedBy: 'u1',
    }
    expect(HabitCheckinSchema.safeParse({ ...base, status: 'feito' }).success).toBe(true)
    expect(HabitCheckinSchema.safeParse({ ...base, status: 'pausa', value: 0 }).success).toBe(true)
    expect(HabitCheckinSchema.safeParse({ ...base, status: 'pausa', value: 1 }).success).toBe(false)
  })

  it('recusa identificador que não bate com hábito e data', () => {
    const checkin = {
      id: 'outro_2026-12-17',
      ownerId: 'u1',
      habitId: 'h1',
      date: '2026-12-17',
      status: 'feito',
      value: 1,
      schemaVersion: 1,
      updatedAt: '2026-12-17T10:00:00.000Z',
      updatedBy: 'u1',
    }
    expect(HabitCheckinSchema.safeParse(checkin).success).toBe(false)
  })

  it('valida a entrada de check-in com data civil', () => {
    expect(CheckinDraftSchema.parse({ date: '2026-12-17' })).toEqual({
      date: '2026-12-17',
      status: 'feito',
      value: 0,
    })
    expect(CheckinDraftSchema.safeParse({ date: '17/12/2026' }).success).toBe(false)
  })
})
