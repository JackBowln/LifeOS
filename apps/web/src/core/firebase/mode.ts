/**
 * Modo de operação do Firebase no navegador.
 * - emulator: conecta aos emuladores locais (desenvolvimento e testes).
 * - remote: projeto real configurado por variáveis públicas VITE_FIREBASE_*.
 * - unavailable: sem configuração; o app segue em modo local, sem contas.
 */
export type FirebaseMode = 'emulator' | 'remote' | 'unavailable'

export interface FirebaseModeInput {
  useEmulators: boolean
  apiKey: string | undefined
  projectId: string | undefined
}

export function resolveFirebaseMode(input: FirebaseModeInput): FirebaseMode {
  if (input.useEmulators) return 'emulator'
  if (input.apiKey && input.projectId) return 'remote'
  return 'unavailable'
}
