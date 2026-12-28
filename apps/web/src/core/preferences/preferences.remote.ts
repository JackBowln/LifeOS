import { doc, getDoc, setDoc } from 'firebase/firestore'
import {
  parsePreferencesSafely,
  UserPreferencesSchema,
  type UserPreferences,
} from '@lifeos/contracts'
import { getFirebase } from '@/core/firebase/firebase'

/** Preferências da conta: users/{uid}/preferences/current. Valores inválidos viram o padrão. */
export async function loadRemotePreferences(uid: string): Promise<UserPreferences | null> {
  const { db } = getFirebase()
  const snap = await getDoc(doc(db, 'users', uid, 'preferences', 'current'))
  return snap.exists() ? parsePreferencesSafely(snap.data()) : null
}

export async function saveRemotePreferences(uid: string, prefs: UserPreferences): Promise<void> {
  const { db } = getFirebase()
  // Valida antes de enviar: o contrato e as regras do Firestore usam o mesmo conjunto de campos.
  const payload = UserPreferencesSchema.parse(prefs)
  await setDoc(doc(db, 'users', uid, 'preferences', 'current'), {
    ...payload,
    // Escondido é o padrão deste cartão. Enviá-lo passaria do limite de 10 das regras antigas, que
    // recusariam qualquer preferência até as novas serem publicadas (ADR-146).
    todayLayout: payload.todayLayout.filter(({ id, visible }) => id !== 'github' || visible),
  })
}
