import type { SpotifyPlayback } from '@lifeos/contracts'

/**
 * Regras de exibição do Spotify (seção 3). Puro: sem rede e sem Vue, para ser testado direto.
 */

/** Rótulos dos estados. "Última ouvida" é histórico, não reprodução ao vivo. */
export const SPOTIFY_STATE_LABEL: Record<SpotifyPlayback['state'], string> = {
  playing: 'Tocando agora',
  paused: 'Pausada',
  last: 'Última ouvida',
  none: 'Sem dados',
}

/** Ação do botão principal: pausa quando tocando, reproduz nos outros casos. */
export function primaryAction(state: SpotifyPlayback['state']): 'play' | 'pause' {
  return state === 'playing' ? 'pause' : 'play'
}

/** Controles aparecem só quando há faixa em reprodução ou pausada e a conta já concedeu o controle. */
export function showsControls(playback: SpotifyPlayback): boolean {
  return playback.canControl && (playback.state === 'playing' || playback.state === 'paused')
}

/** Mensagem curta para a pendência da conexão. Nula quando não há pendência. */
export function issueText(issue: SpotifyPlayback['issue']): string | null {
  if (issue === 'reauth') return 'A conexão com o Spotify expirou ou foi recusada. Conecte de novo.'
  if (issue === 'scope') return 'Falta uma permissão no Spotify. Conecte de novo para liberá-la.'
  return null
}
