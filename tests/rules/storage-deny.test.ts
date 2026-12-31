import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, it } from 'vitest'
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { getBytes, ref, uploadBytes } from 'firebase/storage'

const rules = readFileSync(join(import.meta.dirname, '../../storage.rules'), 'utf8')

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-lifeos',
    storage: { rules },
  })
})

afterAll(async () => {
  await env.cleanup()
})

describe('Storage — deny-by-default (Fase 0)', () => {
  it('nega upload a usuário autenticado', async () => {
    const storage = env.authenticatedContext('alice').storage()
    await assertFails(uploadBytes(ref(storage, 'users/alice/doc.txt'), new Uint8Array([1, 2, 3])))
  })

  it('nega a base de acordes a qualquer conta: só a função a lê (ADR-156)', async () => {
    const path = 'private/chords/v1/3061.json.gz'
    await env.withSecurityRulesDisabled((context) =>
      uploadBytes(ref(context.storage(), path), new Uint8Array([1])).then(() => undefined),
    )
    for (const context of [env.authenticatedContext('alice'), env.unauthenticatedContext()]) {
      await assertFails(getBytes(ref(context.storage(), path)))
      await assertFails(uploadBytes(ref(context.storage(), path), new Uint8Array([2])))
    }
  })

  it('nega leitura a visitante anônimo', async () => {
    const storage = env.unauthenticatedContext().storage()
    await assertFails(getBytes(ref(storage, 'users/alice/doc.txt')))
  })
})
