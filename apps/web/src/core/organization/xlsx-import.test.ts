import { describe, expect, it } from 'vitest'
import { XLSX_BYTES_MAX, xlsxTooLarge } from './xlsx-import'

describe('XLSX: limite de tamanho (ADR-068)', () => {
  it('aceita até 2 MB e recusa acima disso', () => {
    expect(xlsxTooLarge({ size: XLSX_BYTES_MAX })).toBe(false)
    expect(xlsxTooLarge({ size: XLSX_BYTES_MAX + 1 })).toBe(true)
  })
})
