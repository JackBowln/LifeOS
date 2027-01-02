import type * as AlphaTab from '@coderline/alphatab'

/**
 * alphaTab (ADR-170), que lê MusicXML e Guitar Pro. Passa de 1 MB: só é baixado ao anexar ou abrir
 * uma partitura, e fica fora do pré-cache do aplicativo (vite.config.ts).
 */
export type ScoreEngine = typeof AlphaTab
export type Score = AlphaTab.model.Score
export type ScoreView = AlphaTab.AlphaTabApi

export const loadScoreEngine = (): Promise<ScoreEngine> => import('@coderline/alphatab/core')

/** Lança erro quando o arquivo não é de um formato conhecido. */
export function readScore(engine: ScoreEngine, bytes: Uint8Array): Score {
  return engine.importer.ScoreLoader.loadScoreFromBytes(bytes, new engine.Settings())
}

/** Desenha na página, sem tocar som. O logotipo que o alphaTab põe em músicas com mais de 10 compassos
 * é exigência dele e não pode ser escondido. */
export async function createScoreView(
  engine: ScoreEngine,
  element: HTMLElement,
  scale: number,
): Promise<ScoreView> {
  const { default: font } = await import('@coderline/alphatab/font/Bravura.woff2?url')
  const settings = new engine.Settings()
  settings.core.useWorkers = false
  settings.core.smuflFontSources = new Map([[engine.FontFileFormat.Woff2, font]])
  settings.player.playerMode = engine.PlayerMode.Disabled
  settings.display.scale = scale
  return new engine.AlphaTabApi(element, settings)
}
