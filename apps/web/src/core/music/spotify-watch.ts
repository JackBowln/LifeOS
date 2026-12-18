import { onMounted, onUnmounted } from 'vue'
import { useMusicStore } from './music.store'

/** Intervalo de atualização do Spotify (seção 3). */
export const SPOTIFY_REFRESH_MS = 30_000

/**
 * Atualiza a reprodução do Spotify enquanto a aba está visível, a conta conectada e `enabled` for
 * verdadeiro (por exemplo, o widget estar visível no Hoje). Não consulta com a aba oculta.
 */
export function useSpotifyWatch(enabled: () => boolean = () => true): void {
  const music = useMusicStore()
  let timer: ReturnType<typeof setInterval> | undefined

  onMounted(() => {
    if (enabled()) void music.loadSpotify()
    timer = setInterval(() => {
      const visible = document.visibilityState === 'visible'
      if (visible && enabled() && music.spotify?.connected) void music.loadSpotify()
    }, SPOTIFY_REFRESH_MS)
  })

  onUnmounted(() => clearInterval(timer))
}
