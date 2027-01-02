import type { Auth } from 'firebase-admin/auth'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createCasaMenuStore, createMenuGuestStore } from './casa-menu-store'
import { createDigestStore, createInviteEmailStore } from './email-store'

const AT = '2026-12-28T09:00:00.000Z'
const choices = (digest: boolean, casaMenu: boolean) => ({
  digest,
  digestHour: 8,
  casaMenu,
  updatedAt: AT,
  schemaVersion: 1,
})
const auth = {
  getUsers: async (ids: { uid: string }[]) => ({
    users: ids.map(({ uid }) => ({
      uid,
      email: `${uid}@example.com`,
      emailVerified: uid !== 'caio',
      disabled: false,
    })),
    notFound: [],
  }),
} as unknown as Auth

/** Precisa do emulador do Firestore: roda em `pnpm test:rules` e é pulado em `pnpm test:unit`. */
describe.skipIf(!process.env['FIRESTORE_EMULATOR_HOST'])('e-mails no Firestore', () => {
  let app: App
  let db: Firestore
  beforeAll(async () => {
    app = initializeApp({ projectId: 'demo-email-store' }, 'email-store')
    db = getFirestore(app)
    await db.recursiveDelete(db.collection('emailPreferences'))
    await db.recursiveDelete(db.collection('inviteEmailSends'))
    await db.recursiveDelete(db.collection('emailDigestSends'))
    await db.doc('emailPreferences/ana').set(choices(true, false))
    await db.doc('emailPreferences/bia').set(choices(false, true))
    await db.doc('emailPreferences/caio').set(choices(false, true))
    await db.doc('emailPreferences/torto').set({ digest: true })
  })
  afterAll(() => deleteApp(app))

  it('só devolve quem ligou cada tipo e tem e-mail confirmado', async () => {
    expect(await createDigestStore(db, auth).subscribers()).toEqual([{ uid: 'ana', hour: 8 }])
    for (const uid of ['ana', 'bia', 'caio', 'dora'])
      await db.doc(`workspaces/casa/members/${uid}`).set({ role: 'editor' })
    expect(await createCasaMenuStore(db, auth).memberEmails('casa')).toEqual(['bia@example.com'])
    expect(await createCasaMenuStore(db, auth).memberEmails('vazio')).toEqual([])
    expect(await createDigestStore(db, auth).email('caio')).toBeNull()
  })

  it('um endereço entra uma vez por espaço, e só quem confirmou recebe (ADR-171)', async () => {
    await db.recursiveDelete(db.collection('casaMenuGuests'))
    const store = createMenuGuestStore(db)
    const guest = (token: string, workspaceId = 'casa') => ({
      token,
      workspaceId,
      email: 'z@example.com',
      state: 'invited' as const,
      invitedAt: AT,
      answeredAt: null,
      schemaVersion: 1 as const,
    })
    expect(await store.addGuest(guest('t1'))).toEqual(guest('t1'))
    expect(await store.addGuest(guest('t2'))).toEqual(guest('t1'))
    await store.addGuest(guest('t3', 'outra'))
    const confirmed = () => createCasaMenuStore(db, auth).confirmedGuests('casa')
    expect(await confirmed()).toEqual([])
    expect(await store.answer('t1', 'confirmed', AT)).toBe(true)
    expect(await confirmed()).toMatchObject([{ email: 'z@example.com', token: 't1' }])
    await store.removeGuest('t1')
    expect(await store.answer('t1', 'confirmed', AT)).toBe(false)
    expect(await store.guest('t1')).toBeNull()
    expect(await store.guest('t3')).toMatchObject({ workspaceId: 'outra' })
  })

  it('conta tarefas abertas dos espaços da pessoa e documentos, conforme as regras ligadas', async () => {
    const store = createDigestStore(db, auth)
    await db.doc('users/ana/memberships/w1').set({ role: 'owner' })
    await db.doc('users/ana/memberships/w2').set({ role: 'viewer' })
    const task = (path: string, dueDate: string | null, status = 'todo', state = 'active') =>
      db.doc(path).set({ dueDate, status, state })
    await task('workspaces/w1/tasks/a', '2026-12-27')
    await task('workspaces/w1/tasks/b', '2026-12-27', 'done')
    await task('workspaces/w1/tasks/c', '2026-12-27', 'todo', 'deleted')
    await task('workspaces/w1/tasks/d', null)
    await task('workspaces/w2/tasks/e', '2026-12-28', 'waiting')
    await task('workspaces/w2/tasks/f', '2026-12-29')
    await task('workspaces/w3/tasks/g', '2026-12-28')
    const document = (id: string, expiryDate: string, reminderDays: number | null) =>
      db.doc(`users/ana/documents/${id}`).set({
        id,
        ownerId: 'ana',
        state: 'active',
        createdBy: 'ana',
        updatedBy: 'ana',
        createdAt: AT,
        updatedAt: AT,
        version: 0,
        schemaVersion: 1,
        title: id,
        category: 'conducao',
        issueDate: null,
        expiryDate,
        reminderDays,
        holder: '',
        notes: '',
        searchKey: id,
        deletedAt: null,
      })
    await document('vencido', '2026-12-27', null)
    await document('hoje-sem-lembrete', '2026-12-28', null)
    await document('breve', '2027-01-27', 30)
    await document('longe', '2027-01-28', 30)
    expect(await store.counts('ana', '2026-12-28')).toEqual({
      overdue: 1,
      today: 1,
      tomorrow: 1,
      documents: 2,
    })
    await db.doc('users/ana/preferences/current').set({
      schemaVersion: 1,
      timeZone: 'America/Sao_Paulo',
      disabledAlertRules: ['tarefa-atrasada', 'documento-vencendo'],
    })
    expect(await store.timeZone('ana')).toBe('America/Sao_Paulo')
    expect(await store.counts('ana', '2026-12-28')).toMatchObject({ overdue: 0, documents: 0 })
  })

  it('reserva o dia uma vez, mesmo com duas execuções juntas', async () => {
    const store = createDigestStore(db, auth)
    const both = await Promise.all([1, 2].map(() => store.reserveDay('ana', '2026-12-28')))
    expect(both.sort()).toEqual([false, true])
    expect(await store.reserveDay('ana', '2026-12-29')).toBe(true)
    await store.releaseDay('ana')
    expect(await store.reserveDay('ana', '2026-12-29')).toBe(true)
  })

  it('limita os convites do dia, sem contar o mesmo duas vezes', async () => {
    const store = createInviteEmailStore(db)
    expect(await store.reserveInvite('ana', '2026-12-28', 'i1', 1)).toBe(true)
    expect(await store.reserveInvite('ana', '2026-12-28', 'i1', 1)).toBe(true)
    expect(await store.reserveInvite('ana', '2026-12-28', 'i2', 1)).toBe(false)
    expect(await store.reserveInvite('ana', '2026-12-29', 'i2', 1)).toBe(true)
    await store.releaseInvite('ana', '2026-12-28', 'i1')
    expect(await store.reserveInvite('ana', '2026-12-28', 'i2', 1)).toBe(true)
  })
})
