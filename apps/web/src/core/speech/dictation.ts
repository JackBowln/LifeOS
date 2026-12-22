/** Ditado pela Web Speech API do navegador. O tipo não vem no TypeScript: aqui só o que usamos. */
interface Recognition {
  lang: string
  interimResults: boolean
  onresult: ((event: { results: ArrayLike<RecognitionResult> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type RecognitionResult = ArrayLike<{ transcript: string }> & { isFinal: boolean }

function recognitionClass(): (new () => Recognition) | undefined {
  const scope = window as unknown as Record<string, (new () => Recognition) | undefined>
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition
}

export const dictationSupported = (): boolean => recognitionClass() !== undefined

const PROBLEM: Record<string, string> = {
  'not-allowed': 'O navegador não liberou o microfone. Autorize o uso ou digite os itens.',
  'service-not-allowed': 'O ditado está desligado neste navegador. Digite os itens.',
  'audio-capture': 'Nenhum microfone encontrado. Digite os itens.',
  network: 'O ditado precisa de internet. Digite os itens.',
  'language-not-supported': 'O navegador não reconhece este idioma. Digite os itens.',
}

export interface Dictation {
  stop(): void
  abort(): void
}

/**
 * Ouve até `stop`. Cada frase é uma sessão, reaberta em seguida: o modo contínuo repete frases no
 * Chrome do Android. `onEnd` é chamado uma vez, com o problema se houver.
 */
export function startDictation(
  lang: string,
  handlers: {
    onPhrase: (text: string) => void
    onPartial: (text: string) => void
    onEnd: (problem: string | null) => void
  },
): Dictation {
  const recognition = new (recognitionClass()!)()
  let stopping = false
  let problem: string | null = null
  recognition.lang = lang
  recognition.interimResults = true
  recognition.onresult = ({ results }) => {
    const last = results[results.length - 1]
    const text = last?.[0]?.transcript.trim() ?? ''
    handlers.onPartial(last?.isFinal ? '' : text)
    if (last?.isFinal && text) handlers.onPhrase(text)
  }
  recognition.onerror = ({ error }) => {
    // Silêncio não encerra o ditado.
    if (error === 'no-speech' || error === 'aborted') return
    problem = PROBLEM[error] ?? 'O ditado parou. Tente de novo ou digite os itens.'
    stopping = true
  }
  recognition.onend = () => {
    if (stopping) handlers.onEnd(problem)
    else recognition.start()
  }
  recognition.start()
  return {
    stop() {
      stopping = true
      recognition.stop()
    },
    abort() {
      recognition.onend = null
      recognition.onresult = null
      recognition.abort()
    },
  }
}
