import { doc, getDoc, setDoc } from 'firebase/firestore'
import { EmailPreferencesSchema, SCHEMA_VERSION, type EmailPreferences } from '@lifeos/contracts'
import { getFirebase } from '@/core/firebase/firebase'

export type EmailChoices = Omit<EmailPreferences, 'updatedAt' | 'schemaVersion'>

/** Nada é enviado antes de a pessoa ligar. */
export const DEFAULT_EMAIL_CHOICES: EmailChoices = { digest: false, digestHour: 8, casaMenu: false }

/** Lido e gravado só na tela de E-mails: não fica no aparelho com as demais preferências. */
export async function loadEmailChoices(uid: string): Promise<EmailChoices> {
  const snap = await getDoc(doc(getFirebase().db, 'emailPreferences', uid))
  return EmailPreferencesSchema.safeParse(snap.data()).data ?? DEFAULT_EMAIL_CHOICES
}

export async function saveEmailChoices(uid: string, choices: EmailChoices): Promise<void> {
  const value = EmailPreferencesSchema.parse({
    ...choices,
    updatedAt: new Date().toISOString(),
    schemaVersion: SCHEMA_VERSION,
  })
  await setDoc(doc(getFirebase().db, 'emailPreferences', uid), value)
}
