/**
 * Código de barras de produto e livro (ADR-044): EAN-8, UPC-A (12 dígitos) e EAN-13, que inclui o
 * ISBN-13. A validação usa o dígito verificador GS1, então erro de digitação é pego antes de qualquer
 * consulta ou gravação.
 */

export const BARCODE_LENGTHS = [8, 12, 13] as const

/** Remove espaços e hífens que o usuário costuma digitar ou que a foto do código traz. */
export function normalizeBarcode(input: string): string {
  return input.replace(/[\s-]/g, '')
}

/** Dígito verificador GS1 para o corpo do código (tudo menos o último dígito). */
export function gs1CheckDigit(body: string): number {
  let sum = 0
  for (let index = 0; index < body.length; index += 1) {
    const digit = Number(body[body.length - 1 - index])
    sum += digit * (index % 2 === 0 ? 3 : 1)
  }
  return (10 - (sum % 10)) % 10
}

export function isValidBarcode(input: string): boolean {
  const code = normalizeBarcode(input)
  if (!/^\d+$/.test(code)) return false
  if (!(BARCODE_LENGTHS as readonly number[]).includes(code.length)) return false
  return gs1CheckDigit(code.slice(0, -1)) === Number(code.slice(-1))
}
