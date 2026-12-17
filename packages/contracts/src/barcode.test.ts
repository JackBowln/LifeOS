import { describe, expect, it } from 'vitest'
import { gs1CheckDigit, isValidBarcode, normalizeBarcode } from './barcode'

describe('código de barras', () => {
  it('aceita EAN-13 (ISBN-13), UPC-A e EAN-8 com dígito verificador correto', () => {
    expect(isValidBarcode('9780306406157')).toBe(true)
    expect(isValidBarcode('036000291452')).toBe(true)
    expect(isValidBarcode('96385074')).toBe(true)
  })

  it('recusa dígito verificador errado, tamanho inválido e letras', () => {
    expect(isValidBarcode('9780306406158')).toBe(false)
    expect(isValidBarcode('123')).toBe(false)
    expect(isValidBarcode('978030640615A')).toBe(false)
    expect(isValidBarcode('')).toBe(false)
  })

  it('ignora espaços e hífens digitados', () => {
    expect(normalizeBarcode('978-0-306-40615-7')).toBe('9780306406157')
    expect(isValidBarcode('978-0-306-40615-7')).toBe(true)
  })

  it('calcula o dígito verificador GS1', () => {
    expect(gs1CheckDigit('978030640615')).toBe(7)
    expect(gs1CheckDigit('9638507')).toBe(4)
  })
})
