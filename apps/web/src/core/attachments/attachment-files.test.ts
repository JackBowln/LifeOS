import { describe, expect, it } from 'vitest'
import { attachmentName, checkAttachmentFile, sniffBinaryType } from './attachment-files'

const bytes = (...values: number[]) => new Uint8Array(values)
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10)
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0)
const PDF = new TextEncoder().encode('%PDF-1.7\n%âãÏÓ')
const CSV = new TextEncoder().encode('nome,valor\nLeite,4')
const EXE = bytes(0x4d, 0x5a, 0x90, 0x00)

describe('tipo real do arquivo', () => {
  it('reconhece JPEG, PNG, WebP e PDF pelos primeiros bytes', () => {
    expect(sniffBinaryType(JPEG)).toBe('image/jpeg')
    expect(sniffBinaryType(PNG)).toBe('image/png')
    expect(
      sniffBinaryType(bytes(...[0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0], ...[0x57, 0x45, 0x42, 0x50])),
    ).toBe('image/webp')
    expect(sniffBinaryType(PDF)).toBe('application/pdf')
    expect(sniffBinaryType(EXE)).toBeNull()
  })
})

describe('conferência do arquivo antes do envio', () => {
  it('aceita imagem JPEG em campo de imagem', () => {
    expect(checkAttachmentFile('image', { name: 'foto.jpg', size: 6 }, JPEG)).toEqual({
      ok: true,
      contentType: 'image/jpeg',
    })
  })

  it('recusa PDF em campo de imagem e executável renomeado para .png', () => {
    expect(checkAttachmentFile('image', { name: 'nota.pdf', size: PDF.length }, PDF).ok).toBe(false)
    const fake = checkAttachmentFile('image', { name: 'foto.png', size: 4 }, EXE)
    expect(fake.ok).toBe(false)
  })

  it('aceita CSV de texto válido e pelo tipo da extensão, não do navegador', () => {
    expect(checkAttachmentFile('file', { name: 'lista.csv', size: CSV.length }, CSV)).toEqual({
      ok: true,
      contentType: 'text/csv',
    })
  })

  it('recusa texto com byte nulo ou UTF-8 inválido', () => {
    const binaryText = bytes(0x61, 0x00, 0x62)
    expect(checkAttachmentFile('file', { name: 'x.txt', size: 3 }, binaryText).ok).toBe(false)
  })

  it('recusa arquivo vazio e arquivo acima de 10 MB', () => {
    expect(checkAttachmentFile('file', { name: 'a.pdf', size: 0 }, new Uint8Array()).ok).toBe(false)
    const big = checkAttachmentFile('image', { name: 'g.png', size: 10 * 1024 * 1024 + 1 }, PNG)
    expect(big).toEqual({ ok: false, message: 'Use arquivos de até 10 MB.' })
  })
})

describe('nome do anexo', () => {
  it('apara espaços e limita o tamanho', () => {
    expect(attachmentName('  nota.pdf  ')).toBe('nota.pdf')
    expect(attachmentName('x'.repeat(200))).toHaveLength(120)
    expect(attachmentName('   ')).toBe('arquivo')
  })
})
