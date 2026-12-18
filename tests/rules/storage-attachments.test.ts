import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, setDoc } from 'firebase/firestore'
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage'

const firestoreRules = readFileSync(join(import.meta.dirname, '../../firestore.rules'), 'utf8')
const storageRules = readFileSync(join(import.meta.dirname, '../../storage.rules'), 'utf8')

const PNG = { contentType: 'image/png' }
/** Caminho novo a cada teste: o Storage do emulador não é limpo entre eles. */
let counter = 0
const newPath = () => `workspaces/ws1/attachments/t${++counter}/foto.png`

let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-lifeos',
    firestore: { rules: firestoreRules },
    storage: { rules: storageRules },
  })
})

afterAll(async () => {
  await env.cleanup()
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.clearStorage()
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    await setDoc(doc(db, 'workspaces/ws1/members/owner'), { uid: 'owner', role: 'owner' })
    await setDoc(doc(db, 'workspaces/ws1/members/editor'), { uid: 'editor', role: 'editor' })
    await setDoc(doc(db, 'workspaces/ws1/members/viewer'), { uid: 'viewer', role: 'viewer' })
    await setDoc(doc(db, 'workspaces/ws2/members/outsider'), { uid: 'outsider', role: 'owner' })
  })
})

describe('Storage: anexos de campos Imagem e Arquivo (ADR-063)', () => {
  it('dono e editor enviam dentro do espaço; leitor só lê', async () => {
    const PATH = newPath()
    const owner = env.authenticatedContext('owner').storage()
    await assertSucceeds(uploadBytes(ref(owner, PATH), new Uint8Array([1, 2, 3]), PNG))

    const editor = env.authenticatedContext('editor').storage()
    await assertSucceeds(
      uploadBytes(ref(editor, 'workspaces/ws1/attachments/att_2/recibo.pdf'), new Uint8Array([1]), {
        contentType: 'application/pdf',
      }),
    )

    const viewer = env.authenticatedContext('viewer').storage()
    await assertSucceeds(getBytes(ref(viewer, PATH)))
    await assertFails(
      uploadBytes(ref(viewer, 'workspaces/ws1/attachments/att_3/x.png'), new Uint8Array([1]), PNG),
    )
  })

  it('não-membro não lê nem envia; membro de outro espaço também não', async () => {
    const PATH = newPath()
    const owner = env.authenticatedContext('owner').storage()
    await assertSucceeds(uploadBytes(ref(owner, PATH), new Uint8Array([1]), PNG))

    const stranger = env.authenticatedContext('stranger').storage()
    await assertFails(getBytes(ref(stranger, PATH)))

    const outsider = env.authenticatedContext('outsider').storage()
    await assertFails(getBytes(ref(outsider, PATH)))
    await assertFails(uploadBytes(ref(outsider, PATH), new Uint8Array([1]), PNG))
  })

  it('recusa tipo fora da lista e arquivo acima de 10 MB', async () => {
    const owner = env.authenticatedContext('owner').storage()
    await assertFails(
      uploadBytes(ref(owner, 'workspaces/ws1/attachments/att_4/script.exe'), new Uint8Array([1]), {
        contentType: 'application/x-msdownload',
      }),
    )
    await assertFails(
      uploadBytes(
        ref(owner, 'workspaces/ws1/attachments/att_5/grande.png'),
        new Uint8Array(10 * 1024 * 1024 + 1),
        PNG,
      ),
    )
  })

  it('não sobrescreve arquivo existente; remoção é permitida só para quem escreve', async () => {
    const PATH = newPath()
    const owner = env.authenticatedContext('owner').storage()
    await assertSucceeds(uploadBytes(ref(owner, PATH), new Uint8Array([1]), PNG))
    await assertFails(uploadBytes(ref(owner, PATH), new Uint8Array([2]), PNG))

    const viewer = env.authenticatedContext('viewer').storage()
    await assertFails(deleteObject(ref(viewer, PATH)))
    await assertSucceeds(deleteObject(ref(owner, PATH)))
  })
})
