import { describe, expect, it } from 'vitest'
import { hashDistance, hashOfGrid } from './image-hash'

const grid = (light: (column: number, row: number) => number) =>
  Array.from({ length: 72 }, (_, index) => light(index % 9, Math.floor(index / 9)))

describe('impressão da imagem (ADR-112)', () => {
  it('marca onde o ponto é mais claro que o da direita', () => {
    expect(hashOfGrid(grid((column) => 200 - column * 10))).toBe('f'.repeat(16))
    expect(hashOfGrid(grid((column) => column * 10))).toBe('0'.repeat(16))
  })

  it('brilho e contraste mudam, a impressão não', () => {
    const base = (column: number, row: number) => ((column * 37 + row * 59) % 11) * 12
    const lighter = grid((column, row) => base(column, row) * 0.8 + 30)
    expect(hashOfGrid(lighter)).toBe(hashOfGrid(grid(base)))
  })

  it('imagem lisa não tem impressão', () => {
    expect(hashOfGrid(grid((column) => 100 + column))).toBeUndefined()
  })

  it('conta os bits diferentes', () => {
    expect(hashDistance('0000000000000000', '000000000000000f')).toBe(4)
    expect(hashDistance('ffffffffffffffff', '0000000000000000')).toBe(64)
  })
})
