/** Provedores de entrada conhecidos pelo LifeOS. Apple fica fora até existir configuração real. */
export const PROVIDER_IDS = {
  password: 'password',
  google: 'google.com',
} as const

export interface LinkableProviders {
  /** Pode ligar o Google a esta conta. */
  google: boolean
  /** Pode definir senha para entrar com e-mail. */
  password: boolean
}

/**
 * Diz o que ainda pode ser ligado à conta. Nunca faz fusão: uma forma de entrada
 * que já pertence a outra conta é recusada pelo Firebase (credential-already-in-use).
 */
export function linkableProviders(providerIds: readonly string[]): LinkableProviders {
  return {
    google: !providerIds.includes(PROVIDER_IDS.google),
    password: !providerIds.includes(PROVIDER_IDS.password),
  }
}

export const MIN_PASSWORD_LENGTH = 8
