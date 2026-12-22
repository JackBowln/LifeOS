import { describe, expect, it } from 'vitest'
import type { Firestore } from 'firebase-admin/firestore'
import { createAttachmentsStore } from './attachments-store'

/** Firestore mínimo: coleções com documentos lidos por `select().get()`. */
function fakeDb(data: Record<string, Record<string, unknown>[]>): Firestore {
  return {
    collection: (path: string) => ({
      select: () => ({
        get: async () => ({
          docs: (data[path] ?? []).map((doc) => ({ get: (field: string) => doc[field] })),
        }),
      }),
    }),
  } as unknown as Firestore
}

describe('anexos em uso', () => {
  it('conta fotos e campos dos itens e capas das tarefas e imagens das notas, para a limpeza não apagá-los', async () => {
    const store = createAttachmentsStore(
      fakeDb({
        'workspaces/ws1/items': [{ photos: [{ id: 'foto' }], values: { nota: [{ id: 'pdf' }] } }],
        'workspaces/ws1/tasks': [{ cover: { id: 'capa' } }, { cover: null }, {}],
        'workspaces/ws1/notes': [{ body: 'oi ![x](anexo:imagem/foto%20a.png)' }, {}],
      }),
    )
    expect(await store.referencedIds('ws1')).toEqual(new Set(['foto', 'pdf', 'capa', 'imagem']))
  })
})
