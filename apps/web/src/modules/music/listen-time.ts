const LISTEN_TIME = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

/** Data e hora de uma escuta, no horário do aparelho. */
export const formatListenTime = (value: string | number): string =>
  LISTEN_TIME.format(new Date(value))
