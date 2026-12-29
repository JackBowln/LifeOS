import { initializeApp } from 'firebase/app'
// Entrada própria para extensões: sem ela, o pacote traz código que baixa scripts de fora.
import { connectAuthEmulator, getAuth } from 'firebase/auth/web-extension'
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  setDoc,
} from 'firebase/firestore/lite'
import {
  MembershipSchema,
  WorkspaceSchema,
  newInboxItem,
  type InboxCapture,
} from '@lifeos/contracts'

const env = import.meta.env
const emulators = env.VITE_USE_FIREBASE_EMULATORS === 'true'

export const APP_URL: string =
  env.VITE_APP_URL ?? `https://${env.VITE_FIREBASE_PROJECT_ID as string}.web.app`

const app = initializeApp(
  emulators
    ? { apiKey: 'demo-api-key', projectId: 'demo-lifeos', appId: 'demo-app' }
    : {
        apiKey: env.VITE_FIREBASE_API_KEY as string,
        projectId: env.VITE_FIREBASE_PROJECT_ID as string,
        appId: env.VITE_FIREBASE_APP_ID as string | undefined,
      },
)
export const auth = getAuth(app)
const db = getFirestore(app)

if (emulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}

export interface WritableSpace {
  id: string
  name: string
}

/** Espaços em que a pessoa pode gravar, com o pessoal primeiro. */
export async function loadWritableSpaces(uid: string): Promise<WritableSpace[]> {
  const snap = await getDocs(collection(db, 'users', uid, 'memberships'))
  const ids = snap.docs
    .map((entry) => MembershipSchema.safeParse(entry.data()))
    .filter((parsed) => parsed.success && parsed.data.role !== 'viewer')
    .map((parsed) => parsed.data!.workspaceId)
  const spaces = await Promise.all(
    ids.map(async (id) => WorkspaceSchema.parse((await getDoc(doc(db, 'workspaces', id))).data())),
  )
  return spaces.sort((a, b) =>
    a.type === b.type ? a.name.localeCompare(b.name, 'pt-BR') : a.type === 'personal' ? -1 : 1,
  )
}

export async function saveCapture(
  uid: string,
  workspaceId: string,
  capture: InboxCapture,
): Promise<void> {
  const id = crypto.randomUUID()
  await setDoc(
    doc(db, 'workspaces', workspaceId, 'inboxItems', id),
    newInboxItem(capture, { id, workspaceId, uid, now: new Date().toISOString() }),
  )
}
