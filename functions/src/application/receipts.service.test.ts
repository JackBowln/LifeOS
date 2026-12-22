import { describe, expect, it, vi } from 'vitest'
import type { WorkspaceRole } from '@lifeos/contracts'
import { DomainError } from '../domain/errors'
import { createReceiptsService, type ReceiptsStore } from './receipts.service'

const JPEG_B64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]).toString('base64')
const PNG_B64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]).toString('base64')
const TEXT = 'Pão 2,49\nTOTAL 2,49'

function setup(options: { role?: WorkspaceRole | null; reserved?: boolean } = {}) {
  const store: ReceiptsStore = {
    role: vi.fn(async () => (options.role === undefined ? 'editor' : options.role)),
    reserveCall: vi.fn(async () => options.reserved ?? true),
  }
  const vision = { readText: vi.fn(async () => TEXT) }
  const service = createReceiptsService({
    store,
    vision,
    now: () => new Date('2026-12-22T10:00:00Z'),
  })
  const input = (
    over: Partial<{ imageBase64: string; mimeType: 'image/jpeg' | 'image/png' }> = {},
  ) => ({
    workspaceId: 'ws1',
    imageBase64: JPEG_B64,
    mimeType: 'image/jpeg' as const,
    consent: true as const,
    ...over,
  })
  return { service, store, vision, input }
}

describe('receipts.service', () => {
  it('lê a foto de um editor e devolve o rascunho', async () => {
    const { service, vision, input, store } = setup()
    const draft = await service.read(input(), 'u1')
    expect(draft.totalCents).toBe(249)
    expect(draft.lines).toEqual([{ text: 'Pão', amountCents: 249 }])
    expect(vision.readText).toHaveBeenCalledWith(JPEG_B64)
    expect(store.reserveCall).toHaveBeenCalledWith('2026-12', 900)
  })

  it('não deixa leitor (viewer) nem não membro ler a foto', async () => {
    for (const role of [null, 'viewer'] as const) {
      const { service, vision, input } = setup({ role })
      await expect(service.read(input(), 'u1')).rejects.toMatchObject({ code: 'space.forbidden' })
      expect(vision.readText).not.toHaveBeenCalled()
    }
  })

  it('recusa arquivo cujo conteúdo não é do tipo declarado', async () => {
    const { service, vision, input } = setup()
    await expect(service.read(input({ mimeType: 'image/png' }), 'u1')).rejects.toBeInstanceOf(
      DomainError,
    )
    await expect(
      service.read(input({ imageBase64: PNG_B64, mimeType: 'image/jpeg' }), 'u1'),
    ).rejects.toMatchObject({
      code: 'receipt.invalid_image',
    })
    expect(vision.readText).not.toHaveBeenCalled()
  })

  it('recusa foto vazia ou maior que 4 MB, antes de gastar cota', async () => {
    const { service, store, input } = setup()
    await expect(service.read(input({ imageBase64: '' }), 'u1')).rejects.toMatchObject({
      code: 'receipt.invalid_image',
    })
    const big = Buffer.alloc(4 * 1024 * 1024 + 1, 0)
    big[0] = 0xff
    big[1] = 0xd8
    big[2] = 0xff
    await expect(
      service.read(input({ imageBase64: big.toString('base64') }), 'u1'),
    ).rejects.toMatchObject({
      code: 'receipt.invalid_image',
    })
    expect(store.reserveCall).not.toHaveBeenCalled()
  })

  it('para no teto mensal e não chama o Google', async () => {
    const { service, vision, input } = setup({ reserved: false })
    await expect(service.read(input(), 'u1')).rejects.toMatchObject({
      code: 'receipt.quota_exceeded',
    })
    expect(vision.readText).not.toHaveBeenCalled()
  })
})
