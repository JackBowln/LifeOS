import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createFirestoreStore } from './firestore-store'

/** Precisa do emulador do Firestore: roda em `pnpm test:rules` e é pulado em `pnpm test:unit`. */
describe.skipIf(!process.env['FIRESTORE_EMULATOR_HOST'])('auditoria no Firestore', () => {
  let app: App
  let db: Firestore
  beforeAll(async () => {
    app = initializeApp({ projectId: 'demo-spaces-store' }, 'spaces-store')
    db = getFirestore(app)
    await db.recursiveDelete(db.collection('securityAudit'))
    const add = (id: string, workspaceId: string, minute: number) =>
      db.doc(`securityAudit/${id}`).set({
        action: id,
        actorUid: 'ana',
        workspaceId,
        targetUid: null,
        at: `2026-12-31T10:0${minute}:00.000Z`,
        metadata: {},
      })
    // Aceitar um convite grava dois registros no mesmo instante: b e c.
    await Promise.all([
      add('a', 'casa', 1),
      add('b', 'casa', 2),
      add('c', 'casa', 2),
      add('d', 'casa', 3),
      add('x', 'alheio', 4),
    ])
  })
  afterAll(() => deleteApp(app))

  it('pagina só o espaço pedido, sem perder registros do mesmo instante', async () => {
    const store = createFirestoreStore(db)
    const page = (after?: string) =>
      store.transaction(async (tx) => (await tx.listAudit('casa', 2, after))?.map(({ id }) => id))
    const first = await page()
    const second = await page(first?.at(-1))
    expect(first?.[0]).toBe('d')
    expect(second?.at(-1)).toBe('a')
    expect([...first!, ...second!].sort()).toEqual(['a', 'b', 'c', 'd'])
    expect(await page('a')).toEqual([])
    expect(await page('x')).toBeUndefined()
    expect(await page('nao-existe')).toBeUndefined()
  })
})
