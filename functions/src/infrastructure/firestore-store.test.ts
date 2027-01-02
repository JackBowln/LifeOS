import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createSpaceService } from '../application/spaces.service'
import { createFirestoreStore } from './firestore-store'

/** Precisa do emulador do Firestore: roda em `pnpm test:rules` e é pulado em `pnpm test:unit`. */
describe.skipIf(!process.env['FIRESTORE_EMULATOR_HOST'])('espaços no Firestore', () => {
  let app: App
  let db: Firestore
  beforeAll(async () => {
    app = initializeApp(
      { projectId: 'demo-spaces-store', storageBucket: 'demo-spaces-store.appspot.com' },
      'spaces-store',
    )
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
    const store = createFirestoreStore(db, () => getStorage(app).bucket())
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

  it('excluir apaga o espaço, o que é dele fora dele e nada dos outros (LIFE-51)', async () => {
    const bucket = getStorage(app).bucket()
    let created = 0
    const service = createSpaceService({
      store: createFirestoreStore(db, () => bucket),
      now: () => new Date('2027-01-01T10:00:00.000Z'),
      newWorkspaceId: () => `ws${++created}`,
      newToken: () => `token-${created}`,
    })
    const fill = async (name: string) => {
      const { workspaceId } = await service.createSharedSpace({ uid: 'ana', name })
      const { token } = await service.createInvite({
        actorUid: 'ana',
        workspaceId,
        email: 'bia@example.com',
        role: 'editor',
      })
      await service.acceptInvite({
        uid: 'bia',
        authEmail: 'bia@example.com',
        emailVerified: true,
        token,
      })
      await Promise.all([
        db.doc(`workspaces/${workspaceId}/notes/n1`).set({ body: 'x' }),
        db.doc(`workspaces/${workspaceId}/notes/n1/history/1`).set({ body: 'y' }),
        db.doc(`workspaces/${workspaceId}/moduloNovo/m1`).set({ a: 1 }),
        db.doc(`assistantVectors/${workspaceId}/records/r1`).set({ hash: 'h' }),
        db.doc(`casaListLinks/link-${workspaceId}`).set({ workspaceId, revokedAt: null }),
        db.doc(`casaMenuGuests/guest-${workspaceId}`).set({ workspaceId, email: 'z@example.com' }),
        bucket.file(`workspaces/${workspaceId}/attachments/a1/foto.png`).save('foto'),
      ])
      return workspaceId
    }
    /** Caminho de tudo o que existe de um espaço, no banco e no Storage. */
    const left = async (id: string): Promise<string[]> => {
      const walk = async (path: string): Promise<string[]> => {
        const nested = await Promise.all(
          (await db.doc(path).listCollections()).map(async (collection) => {
            const docs = await collection.listDocuments()
            return Promise.all(docs.map((entry) => walk(entry.path)))
          }),
        )
        const self = (await db.doc(path).get()).exists ? [path] : []
        return [...self, ...nested.flat(2)]
      }
      const [invites, [files], ...paths] = await Promise.all([
        db.collection('invites').where('workspaceId', '==', id).get(),
        bucket.getFiles({ prefix: `workspaces/${id}/` }),
        ...[
          `workspaces/${id}`,
          `assistantVectors/${id}`,
          `casaListLinks/link-${id}`,
          `casaMenuGuests/guest-${id}`,
          `users/ana/memberships/${id}`,
          `users/bia/memberships/${id}`,
        ].map(walk),
      ])
      return [...paths.flat(), ...invites.docs.map(({ id }) => id), ...files.map((f) => f.name)]
    }

    const gone = await fill('Sai')
    const kept = await fill('Fica')
    const before = (await left(kept)).sort()
    expect(before).toHaveLength(13)
    await service.deleteSpace({ uid: 'ana', workspaceId: gone, name: 'Sai' })
    expect(await left(gone)).toEqual([])
    expect((await left(kept)).sort()).toEqual(before)
  })
  it('sair apaga as folgas da pessoa e mantém as dos outros (LIFE-93)', async () => {
    const service = createSpaceService({
      store: createFirestoreStore(db, () => getStorage(app).bucket()),
      now: () => new Date('2027-01-01T10:00:00.000Z'),
      newWorkspaceId: () => 'ws-folgas',
      newToken: () => 'token-folgas',
    })
    await db.recursiveDelete(db.doc('workspaces/ws-folgas'))
    const { workspaceId } = await service.createSharedSpace({ uid: 'eva', name: 'Folgas' })
    const { token } = await service.createInvite({
      actorUid: 'eva',
      workspaceId,
      email: 'rui@example.com',
      role: 'editor',
    })
    await service.acceptInvite({
      uid: 'rui',
      authEmail: 'rui@example.com',
      emailVerified: true,
      token,
    })
    const schedule = db.collection(`workspaces/${workspaceId}/scheduleEntries`)
    await Promise.all([
      schedule.doc('r1').set({ createdBy: 'rui' }),
      schedule.doc('r2').set({ createdBy: 'rui' }),
      schedule.doc('e1').set({ createdBy: 'eva' }),
    ])
    await service.leaveSpace({ uid: 'rui', workspaceId })
    expect((await schedule.get()).docs.map(({ id }) => id)).toEqual(['e1'])
    expect((await db.doc(`workspaces/${workspaceId}/members/rui`).get()).exists).toBe(false)
  })
})
