import { describe, expect, it } from 'vitest'
import { cropClipPath, cropRect, NO_CROP, thumbSize } from './attachment-image'

describe('recorte da imagem (ADR-071)', () => {
  it('sem giro, o recorte tira os lados indicados da imagem original', () => {
    const rect = cropRect(200, 100, 0, { ...NO_CROP, right: 50 })
    expect(rect).toMatchObject({
      visualWidth: 200,
      visualHeight: 100,
      x: 0,
      y: 0,
      width: 100,
      height: 100,
    })
  })

  it('com giro de 90°, a largura e a altura trocam antes do recorte', () => {
    const rect = cropRect(200, 100, 1, { ...NO_CROP, top: 10 })
    expect(rect).toMatchObject({
      visualWidth: 100,
      visualHeight: 200,
      x: 0,
      y: 20,
      width: 100,
      height: 180,
    })
  })

  it('nunca devolve tamanho zero', () => {
    const rect = cropRect(10, 10, 0, { top: 45, right: 45, bottom: 45, left: 45 })
    expect(rect.width).toBeGreaterThanOrEqual(1)
    expect(rect.height).toBeGreaterThanOrEqual(1)
  })

  it('a prévia gira o recorte junto com a imagem', () => {
    expect(cropClipPath(NO_CROP, 0)).toBe('inset(0% 0% 0% 0%)')
    // Girando 90° no sentido horário, o lado direito visto é o lado de cima da imagem original.
    expect(cropClipPath({ ...NO_CROP, right: 50 }, 1)).toBe('inset(50% 0% 0% 0%)')
    expect(cropClipPath({ ...NO_CROP, top: 20 }, 1)).toBe('inset(0% 0% 0% 20%)')
  })
})

describe('miniatura (galeria)', () => {
  it('reduz o lado maior até o limite e mantém a proporção', () => {
    expect(thumbSize(1200, 600, 320)).toEqual({ width: 320, height: 160 })
    expect(thumbSize(600, 1200, 320)).toEqual({ width: 160, height: 320 })
  })

  it('imagem pequena não é aumentada', () => {
    expect(thumbSize(200, 100, 320)).toEqual({ width: 200, height: 100 })
  })
})
