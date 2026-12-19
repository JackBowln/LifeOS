import { describe, expect, it } from 'vitest'
import type { WorkspaceRole } from '@lifeos/contracts'
import { ATTACHMENT_QUOTA_BYTES } from '@lifeos/contracts'
import { createAttachmentsService, type AttachmentStore } from './attachments.service'
import { ORPHAN_MIN_AGE_MS, type StoredObject } from '../domain/attachments'

const NOW = new Date('2026-12-19T12:00:00.000Z')
const OLD = new Date(NOW.getTime() - ORPHAN_MIN_AGE_MS - 1000)

function fakeStore(
  roles: Record<string, WorkspaceRole>,
  objects: StoredObject[],
  referenced: string[],
) {
  const deleted: string[] = []
  const store: AttachmentStore = {
    role: async (_ws, uid) => roles[uid] ?? null,
    listObjects: async () => objects,
    referencedIds: async () => new Set(referenced),
    deleteObject: async (name) => {
      deleted.push(name)
    },
  }
  return { store, deleted }
}

const FILES: StoredObject[] = [
  { name: 'workspaces/ws1/attachments/usado/a.jpg', size: 300, created: OLD },
  { name: 'workspaces/ws1/attachments/orfao/b.jpg', size: 200, created: OLD },
  { name: 'workspaces/ws1/attachments/recente/c.jpg', size: 100, created: NOW },
]

describe('serviço de anexos (ADR-077)', () => {
  it('uso: qualquer membro vê o total e a cota; não membro não vê nada', async () => {
    const { store } = fakeStore({ leitor: 'viewer' }, FILES, [])
    const service = createAttachmentsService(store, () => NOW)
    expect(await service.usage('ws1', 'leitor')).toEqual({
      usedBytes: 600,
      limitBytes: ATTACHMENT_QUOTA_BYTES,
    })
    await expect(service.usage('ws1', 'estranho')).rejects.toMatchObject({
      code: 'space.forbidden',
    })
  })

  it('limpeza: leitor não limpa; editor remove só órfão antigo', async () => {
    const roles = { leitor: 'viewer', editor: 'editor' } as Record<string, WorkspaceRole>
    const reader = fakeStore(roles, FILES, ['usado'])
    await expect(
      createAttachmentsService(reader.store, () => NOW).cleanup('ws1', 'leitor'),
    ).rejects.toMatchObject({
      code: 'space.forbidden',
    })
    expect(reader.deleted).toEqual([])

    const editor = fakeStore(roles, FILES, ['usado'])
    const result = await createAttachmentsService(editor.store, () => NOW).cleanup('ws1', 'editor')
    expect(result).toEqual({ removed: 1, kept: 2 })
    expect(editor.deleted).toEqual(['workspaces/ws1/attachments/orfao/b.jpg'])
  })
})
