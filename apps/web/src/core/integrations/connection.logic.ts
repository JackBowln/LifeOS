import {
  SPOTIFY_READ_SCOPES,
  type DisconnectIntegrationInput,
  type IntegrationStatus,
} from '@lifeos/contracts'
import { issueText } from './spotify.logic'

/** Serviços em que a pessoa conecta uma conta própria. */
export type ConnectionProvider = DisconnectIntegrationInput['provider']

export const CONNECTION_LABEL: Record<ConnectionProvider, string> = {
  spotify: 'Spotify',
  listenbrainz: 'ListenBrainz',
  discogs: 'Discogs',
  'google-calendar': 'Google Calendar',
  icloud: 'iCloud',
  github: 'GitHub',
  gmail: 'Gmail',
}

export interface ConnectionProblem {
  text: string
  /** O que resolve: conectar de novo, repetir a leitura ou trocar a conta informada. */
  action: 'reconnect' | 'retry' | 'change'
}

/** Pendência de uma conta conectada, com a ação que a resolve. Nula quando está tudo certo. */
export function connectionProblem(status: IntegrationStatus): ConnectionProblem | null {
  const label = CONNECTION_LABEL[status.provider]
  const code = status.issue ?? status.lastError?.code
  if (code === 'reauth') {
    return {
      text: `A conexão com o ${label} expirou ou foi recusada. Conecte de novo.`,
      action: 'reconnect',
    }
  }
  const missingScope =
    status.provider === 'spotify' &&
    !SPOTIFY_READ_SCOPES.every((scope) => status.scopes.includes(scope))
  if (missingScope) return { text: issueText('scope')!, action: 'reconnect' }
  if (code === 'user_not_found') {
    return {
      text: `O ${label} não encontrou o usuário ${status.account ?? 'informado'}. Troque a conta.`,
      action: 'change',
    }
  }
  if (code === 'rate_limited') {
    return {
      text: `O ${label} limitou as consultas. Tente de novo em alguns minutos.`,
      action: 'retry',
    }
  }
  if (code === 'unavailable') {
    return { text: `O ${label} não respondeu na última tentativa. Tente de novo.`, action: 'retry' }
  }
  return null
}
