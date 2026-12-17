import { describe, expect, it } from 'vitest'
import {
  AppErrorSchema,
  CivilDateSchema,
  DEFAULT_PREFERENCES,
  MoneySchema,
  parsePreferencesSafely,
  RecordBaseSchema,
  TimeZoneSchema,
  UserPreferencesSchema,
} from './index'

describe('CivilDateSchema', () => {
  it('aceita datas reais', () => {
    expect(CivilDateSchema.safeParse('2028-02-29').success).toBe(true)
  })

  it('rejeita datas inexistentes e formatos fora do padrão', () => {
    expect(CivilDateSchema.safeParse('2027-02-29').success).toBe(false)
    expect(CivilDateSchema.safeParse('17/12/2026').success).toBe(false)
    expect(CivilDateSchema.safeParse('2026-13-01').success).toBe(false)
  })
})

describe('TimeZoneSchema', () => {
  it('aceita fusos IANA e rejeita nomes inventados', () => {
    expect(TimeZoneSchema.safeParse('Europe/Lisbon').success).toBe(true)
    expect(TimeZoneSchema.safeParse('Lisboa/Centro').success).toBe(false)
  })
})

describe('MoneySchema', () => {
  it('usa inteiros em unidades menores e moeda ISO 4217', () => {
    expect(MoneySchema.safeParse({ amountMinor: 1250, currency: 'EUR' }).success).toBe(true)
    expect(MoneySchema.safeParse({ amountMinor: 12.5, currency: 'EUR' }).success).toBe(false)
    expect(MoneySchema.safeParse({ amountMinor: 1250, currency: 'euro' }).success).toBe(false)
  })
})

describe('RecordBaseSchema', () => {
  const valid = {
    id: 'r1',
    workspaceId: 'ws1',
    createdBy: 'u1',
    updatedBy: 'u1',
    createdAt: '2026-12-17T10:00:00.000Z',
    updatedAt: '2026-12-17T10:00:00.000Z',
    version: 0,
    schemaVersion: 1,
  }

  it('aplica estado padrão "active" e aceita registro válido', () => {
    const parsed = RecordBaseSchema.parse(valid)
    expect(parsed.state).toBe('active')
  })

  it('rejeita timestamps sem UTC e versão de schema desconhecida', () => {
    expect(RecordBaseSchema.safeParse({ ...valid, createdAt: '2026-12-17 10:00' }).success).toBe(
      false,
    )
    expect(RecordBaseSchema.safeParse({ ...valid, schemaVersion: 2 }).success).toBe(false)
  })
})

describe('AppErrorSchema', () => {
  it('exige código em minúsculas com separadores', () => {
    expect(
      AppErrorSchema.safeParse({
        code: 'auth.expired',
        message: 'Sessão expirada',
        retryable: true,
      }).success,
    ).toBe(true)
    expect(
      AppErrorSchema.safeParse({ code: 'Auth Expired', message: 'x', retryable: false }).success,
    ).toBe(false)
  })
})

describe('UserPreferencesSchema', () => {
  it('define padrões PT-BR, Europe/Lisbon e EUR', () => {
    expect(DEFAULT_PREFERENCES).toMatchObject({
      locale: 'pt-BR',
      timeZone: 'Europe/Lisbon',
      currency: 'EUR',
      theme: 'system',
      firstDayOfWeek: 'monday',
      shortcutsEnabled: true,
    })
  })

  it('cai para o padrão quando a fonte está corrompida', () => {
    expect(parsePreferencesSafely({ theme: 'neon', schemaVersion: 1 })).toEqual(DEFAULT_PREFERENCES)
    expect(parsePreferencesSafely(null)).toEqual(DEFAULT_PREFERENCES)
  })

  it('preserva preferências válidas', () => {
    const parsed = UserPreferencesSchema.parse({
      schemaVersion: 1,
      theme: 'dark',
      currency: 'BRL',
      firstDayOfWeek: 'sunday',
    })
    expect(parsed).toMatchObject({ theme: 'dark', currency: 'BRL', firstDayOfWeek: 'sunday' })
  })
})
