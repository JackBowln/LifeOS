import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore'

const rules = readFileSync(join(import.meta.dirname, '../../firestore.rules'), 'utf8')

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-lifeos-deny',
    firestore: { rules },
  })
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
})

describe('Firestore — deny-by-default', () => {
  it('nega leitura a visitante anônimo, mesmo do perfil', async () => {
    const db = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(db, 'users/alice')))
  })

  it('permite escrever o próprio perfil com campos básicos', async () => {
    const db = env.authenticatedContext('alice').firestore()
    await assertSucceeds(
      setDoc(doc(db, 'users/alice'), {
        displayName: 'Alice',
        schemaVersion: 1,
        createdAt: '2026-12-17T10:00:00.000Z',
      }),
    )
  })

  it('nega campos de segurança no próprio perfil (ex.: papel)', async () => {
    const db = env.authenticatedContext('alice').firestore()
    await assertFails(
      setDoc(doc(db, 'users/alice'), { displayName: 'Alice', role: 'admin', schemaVersion: 1 }),
    )
  })

  it('nega escrita em coleções server-only', async () => {
    const db = env.authenticatedContext('alice').firestore()
    await assertFails(setDoc(doc(db, 'integrationCredentials/x'), { token: 'x' }))
  })

  it('nega caminhos que ainda não têm regra (ex.: tarefas soltas)', async () => {
    const db = env.authenticatedContext('alice').firestore()
    await assertFails(setDoc(doc(db, 'tasks/x'), { title: 'x' }))
  })

  it('links de lista só pelo servidor: ninguém lista, lê ou grava, nem quem criou (ADR-154)', async () => {
    await env.withSecurityRulesDisabled((context) =>
      setDoc(doc(context.firestore(), 'casaListLinks/x'), { createdBy: 'alice' }),
    )
    for (const context of [env.authenticatedContext('alice'), env.unauthenticatedContext()]) {
      const db = context.firestore()
      await assertFails(getDoc(doc(db, 'casaListLinks/x')))
      await assertFails(getDocs(collection(db, 'casaListLinks')))
      await assertFails(setDoc(doc(db, 'casaListLinks/x'), { createdBy: 'alice' }))
    }
  })

  it('quem recebe o cardápio sem conta: endereço e token só no servidor (ADR-171)', async () => {
    await env.withSecurityRulesDisabled((context) =>
      setDoc(doc(context.firestore(), 'casaMenuGuests/x'), { workspaceId: 'ws1' }),
    )
    for (const context of [env.authenticatedContext('alice'), env.unauthenticatedContext()]) {
      const db = context.firestore()
      await assertFails(getDoc(doc(db, 'casaMenuGuests/x')))
      await assertFails(getDocs(collection(db, 'casaMenuGuests')))
      await assertFails(setDoc(doc(db, 'casaMenuGuests/x'), { state: 'confirmed' }))
    }
  })

  it('o assistente só fala com o servidor: nem a própria conta lê ou grava direto (ADR-150)', async () => {
    const db = env.authenticatedContext('alice').firestore()
    for (const path of [
      'assistantSettings/alice',
      'assistantUsage/2026-12',
      'assistantDaily/alice',
      'assistantVectors/casa/records/notes_n1',
      'users/alice/assistantConversations/c1',
    ]) {
      await assertFails(getDoc(doc(db, path)))
      await assertFails(setDoc(doc(db, path), { micros: 0 }))
    }
  })
})
