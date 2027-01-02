import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { getStorage } from 'firebase-admin/storage'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createAccountService, type AccountService } from '../application/account.service'
import { createSpaceService, type SpaceService } from '../application/spaces.service'
import { createAccountStore } from './account-store'
import { createFirestoreStore } from './firestore-store'

const NOW = new Date('2027-01-02T10:00:00.000Z')
const EMAIL = 'ana@example.com'

/** Precisa do emulador do Firestore: roda em `pnpm test:rules` e é pulado em `pnpm test:unit`. */
describe.skipIf(!process.env['FIRESTORE_EMULATOR_HOST'])('exportar e excluir a conta', () => {
  let app: App
  let db: Firestore
  let spaces: SpaceService
  let account: AccountService
  let shared = ''
  const logins: string[] = []
  const bucket = () => getStorage(app).bucket()

  /** Tudo o que existe no banco: caminho e conteúdo. */
  async function everything(): Promise<Map<string, string>> {
    const all = new Map<string, string>()
    const visit = async (parent: Firestore | FirebaseFirestore.DocumentReference) => {
      for (const collection of await parent.listCollections())
        for (const ref of await collection.listDocuments()) {
          const snap = await ref.get()
          if (snap.exists) all.set(ref.path, JSON.stringify(snap.data()))
          await visit(ref)
        }
    }
    await visit(db)
    return all
  }
  const files = async () => (await bucket().getFiles())[0].map(({ name }) => name).sort()
  const remove = (change: Partial<Parameters<AccountService['delete']>[0]> = {}) =>
    account.delete({ uid: 'ana', authEmail: EMAIL, email: EMAIL, signedInAt: NOW, ...change })

  beforeAll(async () => {
    app = initializeApp(
      { projectId: 'demo-account-store', storageBucket: 'demo-account-store.appspot.com' },
      'account-store',
    )
    db = getFirestore(app)
    for (const collection of await db.listCollections()) await db.recursiveDelete(collection)
    await bucket().deleteFiles()
    const store = createFirestoreStore(db, bucket)
    let created = 0
    spaces = createSpaceService({
      store,
      now: () => NOW,
      newWorkspaceId: () => `ws${++created}`,
      newToken: () => `token-${created}`,
    })
    const login = { deleteUser: async (uid: string) => void logins.push(uid) }
    account = createAccountService(
      createAccountStore(db, bucket, () => login, store),
      () => spaces,
      () => NOW,
    )

    for (const uid of ['ana', 'bia', 'ana2']) {
      await spaces.ensurePersonalSpace({ uid })
      await Promise.all([
        db.doc(`users/${uid}`).set({ displayName: uid }),
        db.doc(`users/${uid}/transactions/t1`).set({ amountCents: 1 }),
        db.doc(`users/${uid}/moduloNovo/m1`).set({ a: 1 }),
        db.doc(`users/${uid}/integrations/github`).set({ provider: 'github' }),
        db.doc(`workspaces/personal-${uid}/notes/n1`).set({ body: 'x' }),
        db.doc(`workspaces/personal-${uid}/notes/n1/history/1`).set({ body: 'y' }),
        db.doc(`assistantVectors/personal-${uid}/records/r1`).set({ hash: 'h' }),
        db.doc(`assistantSettings/${uid}`).set({ on: true }),
        db.doc(`assistantDaily/${uid}`).set({ count: 1 }),
        db.doc(`emailPreferences/${uid}`).set({ digest: true }),
        db.doc(`emailDigestSends/${uid}`).set({ day: 'd' }),
        db.doc(`inviteEmailSends/${uid}_2027-01-01`).set({ count: 1 }),
        db.doc(`integrationSecrets/${uid}_github`).set({ uid, accessToken: 'segredo' }),
        db.doc(`integrationPending/p-${uid}`).set({ uid }),
        db.doc(`mcpAccess/m-${uid}`).set({ uid }),
        bucket().file(`workspaces/personal-${uid}/attachments/a1/foto.png`).save('foto'),
      ])
    }
    shared = (await spaces.createSharedSpace({ uid: 'bia', name: 'Casa' })).workspaceId
    const invite = { actorUid: 'bia', workspaceId: shared, email: EMAIL, role: 'editor' as const }
    const { token } = await spaces.createInvite(invite)
    await spaces.acceptInvite({ uid: 'ana', authEmail: EMAIL, emailVerified: true, token })
    await Promise.all([
      db.doc(`workspaces/${shared}/notes/da-ana`).set({ body: 'z', createdBy: 'ana' }),
      db.doc(`workspaces/${shared}/casaAgreements/meu`).set({ participantUids: ['ana', 'bia'] }),
      db.doc(`workspaces/${shared}/casaAgreements/alheio`).set({ participantUids: ['bia'] }),
      bucket().file(`workspaces/${shared}/attachments/a2/nota.pdf`).save('pdf'),
    ])
  })
  afterAll(() => deleteApp(app))

  it('exporta a parte pessoal, sem tokens nem dados de outra conta', async () => {
    const { documents } = await account.export({ uid: 'ana' })
    expect(documents.map(({ path }) => path).sort()).toEqual([
      'assistantSettings/ana',
      'emailPreferences/ana',
      'users/ana',
      'users/ana/integrations/github',
      `users/ana/memberships/personal-ana`,
      `users/ana/memberships/${shared}`,
      'users/ana/moduloNovo/m1',
      'users/ana/transactions/t1',
    ])
    expect(JSON.stringify(documents)).not.toContain('segredo')
  })

  it('exporta só espaços de que é membro, sem acordo de que não participa', async () => {
    const mine = await account.export({ uid: 'ana', workspaceId: 'personal-ana' })
    expect(mine.documents.map(({ path }) => path)).toContain(
      'workspaces/personal-ana/notes/n1/history/1',
    )
    const { documents, files: attachments } = await account.export({
      uid: 'ana',
      workspaceId: shared,
    })
    const paths = documents.map(({ path }) => path)
    expect(paths).toContain(`workspaces/${shared}/casaAgreements/meu`)
    expect(paths).not.toContain(`workspaces/${shared}/casaAgreements/alheio`)
    expect(attachments).toEqual([`workspaces/${shared}/attachments/a2/nota.pdf`])
    await expect(account.export({ uid: 'ana', workspaceId: 'personal-bia' })).rejects.toMatchObject(
      { code: 'space.forbidden' },
    )
  })

  it('recusa sem apagar nada: login antigo, outro e-mail ou dono de espaço', async () => {
    const before = await everything()
    const old = new Date(NOW.getTime() - 11 * 60_000)
    await expect(remove({ signedInAt: old })).rejects.toMatchObject({
      code: 'account.login_required',
    })
    await expect(remove({ email: 'bia@example.com' })).rejects.toMatchObject({
      code: 'account.email_mismatch',
    })
    const bia = { uid: 'bia', authEmail: 'bia@example.com', email: 'bia@example.com' }
    await expect(remove(bia)).rejects.toMatchObject({ code: 'account.owns_spaces' })
    expect(await everything()).toEqual(before)
    expect(logins).toEqual([])
  })

  it('exclui tudo da conta e nada das outras; pode repetir', async () => {
    const before = await everything()
    await remove()
    await remove()
    expect(logins).toEqual(['ana', 'ana'])

    const after = await everything()
    // `ana` como parte inteira do caminho: `ana2` é outra conta.
    const isHers = (path: string) => /(^|[/_-])ana($|[/_])/.test(path)
    expect([...after.keys()].filter(isHers)).toEqual([`workspaces/${shared}/notes/da-ana`])
    expect([...after.values()].join()).not.toContain(EMAIL)
    // O que sumiu é só dela ou o convite com o e-mail dela; o resto está igual.
    for (const [path, data] of before) {
      if (isHers(path) && !path.endsWith('da-ana')) expect(after.has(path), path).toBe(false)
      else if (!path.startsWith('invites/')) expect(after.get(path), path).toBe(data)
    }
    expect(await files()).toEqual([
      'workspaces/personal-ana2/attachments/a1/foto.png',
      'workspaces/personal-bia/attachments/a1/foto.png',
      `workspaces/${shared}/attachments/a2/nota.pdf`,
    ])
  })
})
