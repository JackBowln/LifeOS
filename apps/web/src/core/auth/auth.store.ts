import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore'
import { firebaseMode, getFirebase } from '@/core/firebase/firebase'
import { preparePopup } from '@/core/firebase/popup'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { spacesApi } from '@/core/spaces/spaces.api'
import type { AuthGate } from './guard'
import { limitAuthStart } from './quick-start'
import { authErrorMessage } from './auth.errors'
import { browserStorage, clearUserDrafts } from '@/core/notes/note-recovery'
import { deviceCopyOwner, finishPendingWipe, wipeDeviceCopy } from '@/core/offline/device-copy'
import { isOnline } from '@/core/offline/network'
import { outbox } from '@/core/offline/outbox'

export interface AuthUser {
  uid: string
  email: string | null
  emailVerified: boolean
  displayName: string | null
  providerIds: string[]
}

function toAuthUser(user: User): AuthUser {
  return {
    uid: user.uid,
    email: user.email,
    emailVerified: user.emailVerified,
    displayName: user.displayName,
    providerIds: user.providerData.map((provider) => provider.providerId),
  }
}

/** Com a cópia no aparelho, quanto esperar o servidor ao abrir e de quanto em quanto tentar de novo. */
const START_MS = 3_000
const CONFIRM_MS = 30_000

/** O que o aparelho guarda com identificadores da conta. Rascunhos e fila têm regra própria. */
const ACCOUNT_KEYS = [
  'lifeos.activeSpace.v1',
  'lifeos.assistant-notice.seen',
  'lifeos.habit-reminders.dismissed',
]

/**
 * Sessão do usuário. Em modo "unavailable" (sem Firebase), o app segue sem contas.
 * Ao entrar: garante perfil, espaço pessoal, preferências da conta e a lista de espaços.
 */
export const useAuthStore = defineStore('auth', () => {
  const gate = ref<AuthGate>(firebaseMode === 'unavailable' ? 'unavailable' : 'loading')
  const user = ref<AuthUser | null>(null)
  const actionError = ref<string | null>(null)
  const isBusy = ref(false)
  const emailVerified = computed(() => user.value?.emailVerified ?? false)

  let ready: Promise<void> | null = null

  /** Assina o estado de autenticação uma única vez. Resolve na primeira resposta do Firebase. */
  function init(): Promise<void> {
    if (ready) return ready
    if (firebaseMode === 'unavailable') {
      ready = Promise.resolve()
      return ready
    }
    const { auth, db } = getFirebase()
    const endLimit = deviceCopyOwner() ? limitAuthStart(START_MS) : () => false
    // Se a limpeza falhar de novo, ela fica marcada para a próxima abertura.
    const wiped = finishPendingWipe(db).catch(() => undefined)
    ready = new Promise<void>((resolve) => {
      let first = true
      const onUser = (firebaseUser: User | null) => {
        const owner = deviceCopyOwner()
        // A cópia do aparelho é de uma conta só: saiu ou trocou, ela é apagada (ADR-113).
        if (owner && owner !== firebaseUser?.uid) {
          void wipeDeviceCopy(db)
            .catch(() => undefined)
            .then(() => window.location.replace(firebaseUser ? '/hoje' : '/entrar'))
        }
        if (firebaseUser) {
          outbox.open(firebaseUser.uid)
          user.value = toAuthUser(firebaseUser)
          gate.value = 'signed-in'
          void onSignedIn(firebaseUser.uid, firebaseUser.displayName)
        } else {
          user.value = null
          gate.value = 'signed-out'
          onSignedOut()
        }
        if (first) {
          first = false
          if (endLimit()) void confirmUser()
          resolve()
        }
      }
      void wiped.then(() => onAuthStateChanged(auth, onUser))
    })
    return ready
  }

  /** O app abriu sem resposta do servidor: confirma a conta quando der. Se ela não vale mais, o SDK sai. */
  async function confirmUser(): Promise<void> {
    const current = getFirebase().auth.currentUser
    if (!current) return
    try {
      await reload(current)
      if (user.value?.uid === current.uid) user.value = toAuthUser(current)
    } catch (error) {
      if ((error as { code?: string }).code === 'auth/network-request-failed')
        setTimeout(() => void confirmUser(), CONFIRM_MS)
    }
  }

  async function onSignedIn(uid: string, displayName: string | null): Promise<void> {
    const preferences = usePreferencesStore()
    const spaces = useSpacesStore()
    // Começa já: não depende do perfil nem do espaço, e a tela aceita mudanças desde o início.
    const preferencesBound = preferences.bindRemote(uid)
    // Com a cópia no aparelho, os dados guardados aparecem sem esperar o servidor (ADR-162).
    const copied = deviceCopyOwner() === uid
    if (copied) spaces.start(uid)
    try {
      if (isOnline.value) {
        await ensureProfile(uid, displayName)
        await spacesApi.ensurePersonalSpace()
      }
      await preferencesBound
      if (!copied) spaces.start(uid)
    } catch {
      if (copied) return
      actionError.value = 'Não foi possível carregar sua conta agora. Tente novamente.'
    }
  }

  function onSignedOut(): void {
    outbox.close()
    usePreferencesStore().unbindRemote()
    useSpacesStore().stop()
    for (const key of ACCOUNT_KEYS) browserStorage()?.removeItem(key)
  }

  /** Perfil mínimo (sem e-mail): users/{uid}. Criado na primeira entrada. */
  async function ensureProfile(uid: string, displayName: string | null): Promise<void> {
    const { db } = getFirebase()
    const ref = doc(db, 'users', uid)
    const snap = await getDoc(ref)
    const now = new Date().toISOString()
    if (snap.exists()) {
      if (displayName && snap.data().displayName !== displayName)
        await updateDoc(ref, { displayName, updatedAt: now })
      return
    }
    await setDoc(ref, {
      displayName: displayName ?? '',
      createdAt: now,
      updatedAt: now,
      schemaVersion: 1,
    })
  }

  /** Executa uma ação de conta com estado de carregamento e mensagem de erro padronizada. */
  async function run(action: () => Promise<void | boolean>, fallback: string): Promise<boolean> {
    isBusy.value = true
    actionError.value = null
    try {
      await action()
      return true
    } catch (error) {
      actionError.value =
        error instanceof Error && 'code' in error ? authErrorMessage(error) : fallback
      return false
    } finally {
      isBusy.value = false
    }
  }

  function signInWithEmail(email: string, password: string) {
    return run(async () => {
      await signInWithEmailAndPassword(getFirebase().auth, email, password)
    }, 'Não foi possível entrar agora.')
  }

  function signUpWithEmail(name: string, email: string, password: string) {
    return run(async () => {
      const { auth } = getFirebase()
      const credential = await createUserWithEmailAndPassword(auth, email, password)
      await updateProfile(credential.user, { displayName: name })
      await sendEmailVerification(credential.user)
    }, 'Não foi possível criar sua conta agora.')
  }

  /** Liga o Google à conta atual. Não funde contas: se o Google já pertence a outra, o Firebase recusa. */
  function linkGoogle() {
    return run(async () => {
      const current = getFirebase().auth.currentUser
      if (!current) throw new Error('no-user')
      await linkWithPopup(current, new GoogleAuthProvider())
      user.value = toAuthUser(current)
    }, 'Não foi possível ligar o Google agora.')
  }

  /** Define uma senha para também entrar com e-mail (conta criada só com Google). */
  function addPassword(password: string) {
    return run(async () => {
      const current = getFirebase().auth.currentUser
      if (!current?.email) throw new Error('no-user')
      await linkWithCredential(current, EmailAuthProvider.credential(current.email, password))
      user.value = toAuthUser(current)
    }, 'Não foi possível definir a senha agora.')
  }

  /** Chamada pelas telas que mostram um botão do Google. */
  function prepareGoogle(): void {
    if (firebaseMode !== 'unavailable') preparePopup(getFirebase().auth)
  }

  function signInWithGoogle() {
    return run(async () => {
      await signInWithPopup(getFirebase().auth, new GoogleAuthProvider())
    }, 'Não foi possível entrar com Google agora.')
  }

  /** Entra de novo na mesma conta, antes de uma ação sem volta. Sem senha, pela janela do Google. */
  function reauthenticate(password?: string) {
    return run(async () => {
      const current = getFirebase().auth.currentUser
      if (!current?.email) throw new Error('no-user')
      if (password === undefined) await reauthenticateWithPopup(current, new GoogleAuthProvider())
      else
        await reauthenticateWithCredential(
          current,
          EmailAuthProvider.credential(current.email, password),
        )
      // O servidor lê a hora do login no token.
      await current.getIdToken(true)
    }, 'Não foi possível confirmar que é você agora.')
  }

  /**
   * Envia o link de redefinição. A resposta é sempre neutra, para não revelar
   * se existe conta com aquele e-mail.
   */
  function requestPasswordReset(email: string) {
    return run(async () => {
      try {
        await sendPasswordResetEmail(getFirebase().auth, email)
      } catch (error) {
        // Erros de existência são ignorados de propósito (resposta neutra).
        if (!(
          error instanceof Error &&
          'code' in error &&
          (error as { code: string }).code === 'auth/user-not-found'
        )) {
          throw error
        }
      }
      return true
    }, 'Não foi possível enviar o e-mail agora.')
  }

  function resendVerification() {
    return run(async () => {
      const current = getFirebase().auth.currentUser
      if (current) await sendEmailVerification(current)
      return true
    }, 'Não foi possível reenviar o e-mail agora.')
  }

  /** Recarrega o usuário para ler o estado de verificação após o clique no e-mail. */
  function refreshVerification() {
    return run(async () => {
      const current = getFirebase().auth.currentUser
      if (current) {
        await current.reload()
        // Força um token novo: o backend lê email_verified do token, que pode estar antigo.
        await current.getIdToken(true)
        user.value = toAuthUser(current)
      }
      return true
    }, 'Não foi possível atualizar agora.')
  }

  /** Sair apaga deste dispositivo os rascunhos de notas (ADR-059) e a fila de envio (ADR-113) da conta. */
  function signOut() {
    return run(async () => {
      const uid = user.value?.uid
      if (uid) {
        clearUserDrafts(browserStorage(), uid)
        outbox.clear(uid)
      }
      await firebaseSignOut(getFirebase().auth)
    }, 'Não foi possível sair agora.')
  }

  return {
    gate,
    user,
    emailVerified,
    actionError,
    isBusy,
    init,
    signInWithEmail,
    signUpWithEmail,
    prepareGoogle,
    signInWithGoogle,
    linkGoogle,
    addPassword,
    reauthenticate,
    requestPasswordReset,
    resendVerification,
    refreshVerification,
    signOut,
  }
})
