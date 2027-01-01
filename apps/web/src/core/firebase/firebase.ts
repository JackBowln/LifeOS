import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app'
import {
  browserLocalPersistence,
  browserSessionPersistence,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
  type Auth,
} from 'firebase/auth'
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore'
import { connectFunctionsEmulator, getFunctions, type Functions } from 'firebase/functions'
import { env } from '@/core/config/env'
import { deviceCopyOwner } from '@/core/offline/device-copy'
import { resolveFirebaseMode, type FirebaseMode } from './mode'
import { backgroundPopupResolver } from './popup'

/** Região das funções. Alinhada aos dados na Europa (ADR-017). */
export const FUNCTIONS_REGION = 'europe-west1'

export const EMULATOR_HOST = '127.0.0.1'
export const EMULATOR_PORTS = {
  auth: 9099,
  firestore: 8080,
  functions: 5001,
  storage: 9199,
} as const

export const firebaseMode: FirebaseMode = resolveFirebaseMode({
  useEmulators: env.useFirebaseEmulators,
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
})

export interface FirebaseServices {
  app: FirebaseApp
  auth: Auth
  db: Firestore
  functions: Functions
}

let services: FirebaseServices | undefined

/**
 * Inicializa o Firebase uma única vez. Só deve ser chamado quando firebaseMode !== 'unavailable'.
 * Em modo emulador, usa o projeto de demonstração "demo-lifeos" (sem credenciais reais).
 */
export function getFirebase(): FirebaseServices {
  if (services) return services
  if (firebaseMode === 'unavailable') {
    throw new Error('Firebase não configurado')
  }

  const config =
    firebaseMode === 'emulator'
      ? {
          apiKey: 'demo-api-key',
          // Sem domínio o SDK recusa o login com Google, mesmo no emulador.
          authDomain: 'demo-lifeos.firebaseapp.com',
          projectId: 'demo-lifeos',
          appId: 'demo-app',
          // O emulador aceita qualquer bucket; sem ele o Storage recusa todo envio.
          storageBucket: 'demo-lifeos.appspot.com',
        }
      : {
          apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string,
          authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
          projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string,
          storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
          messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as
            string | undefined,
          appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
        }

  const app = getApps().length > 0 ? getApp() : initializeApp(config)
  // Igual ao getAuth, menos a espera pela janela do Google.
  const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
    popupRedirectResolver: backgroundPopupResolver(),
  })
  // A cópia no aparelho só existe quando a pessoa a ligou nas configurações (ADR-113).
  const db = deviceCopyOwner()
    ? initializeFirestore(app, {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      })
    : getFirestore(app)
  const functions = getFunctions(app, FUNCTIONS_REGION)

  if (firebaseMode === 'emulator') {
    connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${EMULATOR_PORTS.auth}`, {
      disableWarnings: true,
    })
    connectFirestoreEmulator(db, EMULATOR_HOST, EMULATOR_PORTS.firestore)
    connectFunctionsEmulator(functions, EMULATOR_HOST, EMULATOR_PORTS.functions)
  }

  services = { app, auth, db, functions }
  return services
}

/** Endereço de uma função HTTP, para clientes de fora do app. */
export function functionUrl(name: string): string {
  const project = getFirebase().app.options.projectId!
  return firebaseMode === 'emulator'
    ? `http://${EMULATOR_HOST}:${EMULATOR_PORTS.functions}/${project}/${FUNCTIONS_REGION}/${name}`
    : `https://${FUNCTIONS_REGION}-${project}.cloudfunctions.net/${name}`
}
