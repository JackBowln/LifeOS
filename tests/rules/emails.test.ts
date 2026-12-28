import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore'

const rules = readFileSync(join(import.meta.dirname, '../../firestore.rules'), 'utf8')
const valid = {
  digest: true,
  digestHour: 8,
  casaMenu: false,
  updatedAt: '2026-12-28T09:00:00.000Z',
  schemaVersion: 1,
}

let env: RulesTestEnvironment
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-lifeos-emails', firestore: { rules } })
})
afterAll(() => env.cleanup())

describe('preferências de e-mail (ADR-145)', () => {
  it('só a própria pessoa lê e grava', async () => {
    const ana = env.authenticatedContext('ana').firestore()
    const bia = env.authenticatedContext('bia').firestore()
    await assertSucceeds(setDoc(doc(ana, 'emailPreferences/ana'), valid))
    await assertSucceeds(getDoc(doc(ana, 'emailPreferences/ana')))
    await assertFails(getDoc(doc(bia, 'emailPreferences/ana')))
    await assertFails(setDoc(doc(bia, 'emailPreferences/ana'), valid))
    await assertFails(getDocs(collection(ana, 'emailPreferences')))
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'emailPreferences/ana')))
    await assertFails(deleteDoc(doc(ana, 'emailPreferences/ana')))
  })

  it('recusa valores fora do contrato', async () => {
    const ref = doc(env.authenticatedContext('ana').firestore(), 'emailPreferences/ana')
    for (const bad of [
      { ...valid, digestHour: 24 },
      { ...valid, digestHour: '8' },
      { ...valid, digest: 'sim' },
      { ...valid, email: 'outra@example.com' },
      { digest: true, digestHour: 8, updatedAt: valid.updatedAt, schemaVersion: 1 },
    ])
      await assertFails(setDoc(ref, bad))
  })

  it('o controle de envios é só do servidor', async () => {
    const ana = env.authenticatedContext('ana').firestore()
    for (const path of ['emailDigestSends/ana', 'inviteEmailSends/ana_2026-12-28']) {
      await assertFails(getDoc(doc(ana, path)))
      await assertFails(setDoc(doc(ana, path), { day: '2026-12-28' }))
    }
  })
})
