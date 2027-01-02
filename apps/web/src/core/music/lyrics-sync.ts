import type { SpotifyPlayback } from '@lifeos/contracts'
import { spotifyTrackIdFrom } from './chart.logic'

/** Letra que acompanha a faixa do Spotify (ADR-176). Só cálculo: nada é pedido nem gravado. */

export interface LyricLine {
  atMs: number
  /** Vazio em trecho sem voz. */
  text: string
}

const TIMES = /^((?:\[\d+:\d+(?:[.:]\d+)?\]\s*)+)(.*)$/

/** Linhas de uma letra com tempos ("[01:02.50] verso"), em ordem. Um verso pode ter vários tempos. */
export function timedLines(synced: string): LyricLine[] {
  return synced
    .split('\n')
    .flatMap((line) => {
      const [, times = '', text = ''] = TIMES.exec(line.trim()) ?? []
      return [...times.matchAll(/\[(\d+):(\d+)(?:[.:](\d+))?\]/g)].map(
        ([, minutes, seconds, fraction = '0']) => ({
          atMs: Math.round((Number(minutes) * 60 + Number(`${seconds}.${fraction}`)) * 1000),
          text: text.trim(),
        }),
      )
    })
    .sort((a, b) => a.atMs - b.atMs)
}

/** O Spotify está nesta faixa, tocando ou em pausa, e disse em que ponto. */
export function isOnTrack(playback: SpotifyPlayback | null, trackId: string): boolean {
  return (
    (playback?.state === 'playing' || playback?.state === 'paused') &&
    typeof playback.track?.progressMs === 'number' &&
    spotifyTrackIdFrom(playback.track.url ?? '') === trackId
  )
}

/**
 * Posição estimada: a última informada mais o tempo desde então, só com a faixa tocando. Conta de
 * `fetchedAt` porque o servidor pode devolver uma leitura de segundos atrás.
 * shortcut: confia no relógio do aparelho; fora de hora, a diferença é constante e o ajuste resolve.
 */
export function positionMs(playback: SpotifyPlayback, now: number): number {
  const elapsed =
    playback.state === 'playing' ? Math.max(0, now - Date.parse(playback.fetchedAt)) : 0
  return (playback.track?.progressMs ?? 0) + elapsed
}

/** Índice do verso que soa nesse ponto; -1 antes do primeiro. */
export function lineAt(lines: readonly LyricLine[], position: number): number {
  return lines.filter((line) => line.atMs <= position).length - 1
}
