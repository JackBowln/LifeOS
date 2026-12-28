import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { CalendarEvent, IntegrationStatus } from '@lifeos/contracts'
import { createFirestoreIntegrationStore } from './integration-store'

const status = {
  provider: 'google-calendar',
  connected: true,
  connectedAt: '2026-12-28T09:00:00.000Z',
  account: null,
  scopes: [],
  issue: null,
  lastSuccessAt: null,
  lastError: null,
} satisfies IntegrationStatus
const event = (id: string): CalendarEvent => ({
  id,
  title: id,
  months: ['2026-12'],
  allDay: true,
  start: '2026-12-28',
  end: '2026-12-29',
})

/** Precisa do emulador do Firestore: roda em `pnpm test:rules` e é pulado em `pnpm test:unit`. */
describe.skipIf(!process.env['FIRESTORE_EMULATOR_HOST'])('eventos do Google no Firestore', () => {
  let app: App
  let db: Firestore
  beforeAll(() => {
    app = initializeApp({ projectId: 'demo-integration-store' }, 'integration-store')
    db = getFirestore(app)
  })
  afterAll(() => deleteApp(app))
  const ids = async (uid: string) =>
    (await db.collection(`users/${uid}/googleEvents`).get()).docs.map((entry) => entry.id)

  it('grava em lotes, aplica mudanças e, na leitura completa, apaga o que não veio', async () => {
    const store = createFirestoreIntegrationStore(db)
    await store.saveConnection('ana', status, { accessToken: 'x' })
    const many = Array.from({ length: 950 }, (_, index) => event(`e${index}`))
    await store.writeEvents('ana', status, { events: many, removed: [], replace: true })
    const change = { events: [event('novo')], removed: ['e1', 'inexistente'], replace: false }
    await store.writeEvents('ana', status, change)
    const after = await ids('ana')
    expect(after).toHaveLength(950)
    expect(after).not.toContain('e1')
    await store.writeEvents('ana', status, {
      events: [event('e5')],
      removed: [],
      replace: true,
    })
    expect(await ids('ana')).toEqual(['e5'])
  })

  it('leitura atrasada não grava depois de trocar a conta nem depois de desconectar', async () => {
    const store = createFirestoreIntegrationStore(db)
    const late = { events: [event('atrasado')], removed: [], replace: true }
    await store.saveConnection('bia', { ...status, connectedAt: '2026-12-28T10:00:00.000Z' }, {})
    await store.writeEvents('bia', status, late)
    await store.deleteConnection('bia', 'google-calendar')
    await store.writeEvents('bia', status, late)
    expect(await ids('bia')).toEqual([])
  })

  it('cada calendário tem a própria cópia', async () => {
    const store = createFirestoreIntegrationStore(db)
    const icloud = { ...status, provider: 'icloud' as const }
    const one = { events: [event('x')], removed: [], replace: true }
    for (const current of [status, icloud]) {
      await store.saveConnection('davi', current, {})
      await store.writeEvents('davi', current, one)
    }
    await store.clearEvents('davi', 'google-calendar')
    expect(await ids('davi')).toEqual([])
    expect((await db.collection('users/davi/icloudEvents').get()).size).toBe(1)
  })

  it('renovar o token muda só o segredo, e trocar a conta apaga o ponto de sincronização', async () => {
    const store = createFirestoreIntegrationStore(db)
    await store.saveConnection('caio', status, { accessToken: 'velho', refreshToken: 'r' })
    await store.updateConnection('caio', status, {}, { accessToken: 'novo', syncToken: 's' })
    expect(await store.getSecret('caio', 'google-calendar')).toEqual({
      accessToken: 'novo',
      refreshToken: 'r',
      syncToken: 's',
    })
    await store.saveConnection('caio', status, { accessToken: 'outra' })
    expect(await store.getSecret('caio', 'google-calendar')).toEqual({ accessToken: 'outra' })
  })
})
