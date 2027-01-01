import { connectStorageEmulator, getStorage, type FirebaseStorage } from 'firebase/storage'
import { EMULATOR_HOST, EMULATOR_PORTS, firebaseMode, getFirebase } from './firebase'

let storage: FirebaseStorage | undefined

/** Fora de firebase.ts para só chegar ao navegador com a primeira tela que usa anexos (ADR-160). */
export function getFirebaseStorage(): FirebaseStorage {
  if (storage) return storage
  storage = getStorage(getFirebase().app)
  if (firebaseMode === 'emulator') {
    connectStorageEmulator(storage, EMULATOR_HOST, EMULATOR_PORTS.storage)
  }
  return storage
}
