import type { ScheduleEntry, ScheduleKind } from '@lifeos/contracts'

/** Regras de folgas e dias de trabalho (ADR-122), sem efeitos colaterais. */

export const KIND_LABEL: Record<ScheduleKind, string> = {
  folga: 'Folga',
  trabalho: 'Trabalho',
}

const dateFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' })

export function periodText(period: Pick<ScheduleEntry, 'startDate' | 'endDate'>): string {
  const [start, end] = [period.startDate, period.endDate].map((date) =>
    dateFormat.format(new Date(`${date}T00:00:00Z`)),
  )
  return start === end ? `${start}` : `${start} a ${end}`
}

export interface PersonDay {
  uid: string
  name: string
  kind: ScheduleKind
  note: string
}

const spanOf = (entry: ScheduleEntry) => Date.parse(entry.endDate) - Date.parse(entry.startDate)
const latestFirst = (a: ScheduleEntry, b: ScheduleEntry) => b.updatedAt.localeCompare(a.updatedAt)

/**
 * Situação de cada pessoa no dia. Se dois períodos dela cobrem o dia, vale o mais curto (a folga de
 * quarta dentro da semana de trabalho); empate fica com o alterado por último. Quem não registrou
 * nada para o dia não aparece: ausência de registro não é folga nem trabalho.
 */
export function peopleOn(entries: readonly ScheduleEntry[], date: string): PersonDay[] {
  const chosen = new Map<string, ScheduleEntry>()
  const names = new Map<string, string>()
  for (const entry of [...entries].sort(latestFirst)) {
    // O nome mais recente vale para todos os períodos da pessoa.
    if (!names.has(entry.createdBy)) names.set(entry.createdBy, entry.personName)
    if (date < entry.startDate || date > entry.endDate) continue
    const current = chosen.get(entry.createdBy)
    if (!current || spanOf(entry) < spanOf(current)) chosen.set(entry.createdBy, entry)
  }
  return [...chosen.values()]
    .map((entry) => ({
      uid: entry.createdBy,
      name: names.get(entry.createdBy) ?? entry.personName,
      kind: entry.kind,
      note: entry.note,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.uid.localeCompare(b.uid))
}

/** Períodos de uma pessoa: os atuais e futuros do mais próximo ao mais distante; os passados ao contrário. */
export function periodsOf(entries: readonly ScheduleEntry[], uid: string | null, today: string) {
  const mine = entries
    .filter((entry) => entry.createdBy === uid)
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate))
  return {
    upcoming: mine.filter((entry) => entry.endDate >= today),
    past: mine.filter((entry) => entry.endDate < today).reverse(),
  }
}
