import { beforeEach, describe, expect, it, vi } from 'vitest'
import { runTransaction } from 'firebase/firestore'
import { ConflictError } from '@/core/work/work.repo'
import { createOrgIfAbsent } from './organization.repo'

vi.mock('firebase/firestore', async (original) => ({
  ...(await original<object>()),
  doc: vi.fn(() => ({})),
  runTransaction: vi.fn(),
}))
vi.mock('@/core/firebase/firebase', () => ({ getFirebase: () => ({ db: {} }) }))

const mine = { title: 'Lista', updatedAt: '2026-12-25T10:00:00.000Z', updatedBy: 'ana', version: 0 }
const set = vi.fn()

/** Roda a transação com o que já existe na conta. */
function withStored(stored: Record<string, unknown> | null): void {
  vi.mocked(runTransaction).mockImplementation(async (_db, run) =>
    run({
      get: async () => ({ exists: () => stored !== null, get: (key: string) => stored?.[key] }),
      set,
    } as never),
  )
}
const create = () => createOrgIfAbsent({ workspaceId: 'casa' }, 'notes', 'n1', mine)

describe('createOrgIfAbsent', () => {
  beforeEach(() => set.mockClear())

  it('cria quando não existe', async () => {
    withStored(null)
    await create()
    expect(set).toHaveBeenCalledTimes(1)
  })

  it('repetida depois de resposta perdida, reconhece a própria gravação', async () => {
    withStored(mine)
    await expect(create()).resolves.toBeUndefined()
    expect(set).not.toHaveBeenCalled()
  })

  it.each([
    ['outra pessoa', { updatedBy: 'bia' }],
    ['outro horário', { updatedAt: '2026-12-25T10:00:01.000Z' }],
    ['versão seguinte', { version: 1 }],
  ])('continua sendo conflito com %s', async (_caso, change) => {
    withStored({ ...mine, ...change })
    await expect(create()).rejects.toBeInstanceOf(ConflictError)
    expect(set).not.toHaveBeenCalled()
  })
})
