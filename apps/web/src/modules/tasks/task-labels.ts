import type { TaskLabelColor } from '@lifeos/contracts'

/** Classes inteiras: o Tailwind só gera o que encontra escrito. */
export const LABEL_TONE: Record<TaskLabelColor, string> = {
  teal: 'text-hue-teal',
  indigo: 'text-hue-indigo',
  amber: 'text-hue-amber',
  rose: 'text-hue-rose',
  sky: 'text-hue-sky',
  violet: 'text-hue-violet',
}

export const LABEL_COLOR_NAME: Record<TaskLabelColor, string> = {
  teal: 'Verde',
  indigo: 'Anil',
  amber: 'Âmbar',
  rose: 'Rosa',
  sky: 'Azul',
  violet: 'Violeta',
}
