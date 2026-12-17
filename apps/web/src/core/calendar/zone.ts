/**
 * Conversões de fuso horário sem bibliotecas: horário de parede em um fuso (ex.: Europe/Lisbon)
 * para instante UTC, e o inverso. Usa Intl, então respeita horário de verão.
 */

function partsIn(instant: Date, timeZone: string): Record<string, number> {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  const values: Record<string, number> = {}
  for (const part of formatter.formatToParts(instant)) {
    if (part.type !== 'literal') values[part.type] = Number(part.value)
  }
  return values
}

/** Diferença, em milissegundos, entre o horário de parede do fuso e UTC naquele instante. */
function offsetMs(instant: Date, timeZone: string): number {
  const parts = partsIn(instant, timeZone)
  const wallAsUtc = Date.UTC(
    parts.year ?? 1970,
    (parts.month ?? 1) - 1,
    parts.day ?? 1,
    parts.hour ?? 0,
    parts.minute ?? 0,
    parts.second ?? 0,
  )
  return wallAsUtc - Math.floor(instant.getTime() / 1000) * 1000
}

/** Data civil AAAA-MM-DD mais minutos desde a meia-noite, no fuso informado, para instante UTC. */
export function zonedToUtc(civilDate: string, minutesOfDay: number, timeZone: string): Date {
  const [year, month, day] = civilDate.split('-').map(Number)
  const wallAsUtc = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, 0, minutesOfDay)
  // Duas passagens acertam o deslocamento quando a data cai perto da troca de horário.
  const first = wallAsUtc - offsetMs(new Date(wallAsUtc), timeZone)
  return new Date(wallAsUtc - offsetMs(new Date(first), timeZone))
}

/** Minutos desde a meia-noite do horário de parede do instante, no fuso informado. */
export function minutesOfDayIn(instant: Date, timeZone: string): number {
  const parts = partsIn(instant, timeZone)
  return (parts.hour ?? 0) * 60 + (parts.minute ?? 0)
}

/** Data civil (AAAA-MM-DD) do instante no fuso informado. */
export function civilDateOf(instant: Date, timeZone: string): string {
  const parts = partsIn(instant, timeZone)
  const pad = (value: number | undefined) => String(value ?? 0).padStart(2, '0')
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`
}
