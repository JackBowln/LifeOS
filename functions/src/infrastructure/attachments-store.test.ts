import { describe, expect, it } from 'vitest'
import type { Firestore } from 'firebase-admin/firestore'
import { createAttachmentsStore } from './attachments-store'

/** Firestore mínimo: coleções com documentos lidos por `select().get()`. O id é a posição na lista. */
function fakeDb(data: Record<string, Record<string, unknown>[]>): Firestore {
  const db = {
    collection: (path: string) => ({
      select: () => ({
        get: async () => ({
          docs: (data[path] ?? []).map((doc, index) => ({
            get: (field: string) => doc[field],
            ref: { collection: (name: string) => db.collection(`${path}/${index}/${name}`) },
          })),
        }),
      }),
    }),
  }
  return db as unknown as Firestore
}

describe('anexos em uso', () => {
  it('conta fotos, campos e recibos dos itens e capas das tarefas e imagens das notas, para a limpeza não apagá-los', async () => {
    const store = createAttachmentsStore(
      fakeDb({
        'workspaces/ws1/items': [
          {
            photos: [{ id: 'foto' }],
            values: { nota: [{ id: 'pdf' }] },
            warranty: { receipts: [{ id: 'recibo' }] },
          },
          { warranty: null },
        ],
        'workspaces/ws1/tasks': [{ cover: { id: 'capa' } }, { cover: null }, {}],
        'workspaces/ws1/notes': [{ body: 'oi ![x](anexo:imagem/foto%20a.png)' }, {}],
        'workspaces/ws1/notes/1/history': [{ body: '![y](anexo:antiga/b.png)' }],
      }),
    )
    expect(await store.referencedIds('ws1')).toEqual(
      new Set(['foto', 'pdf', 'recibo', 'capa', 'imagem', 'antiga']),
    )
  })
})
