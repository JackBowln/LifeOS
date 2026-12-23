import type { Interview, InterviewFormat, InterviewKind, InterviewStatus } from '@lifeos/contracts'

/**
 * Entrevistas (ADR-053). Funções puras: a lista de próximas, as que pedem desfecho e o horário local
 * convertido para UTC. Comparações usam Date.parse, porque strings ISO com frações diferentes não
 * ordenam bem como texto.
 */

export const KIND_LABEL: Record<InterviewKind, string> = {
  rh: 'RH',
  tecnica: 'Técnica',
  gestor: 'Gestor',
  final: 'Final',
  outra: 'Outra',
}

export const FORMAT_LABEL: Record<InterviewFormat, string> = {
  online: 'Online',
  presencial: 'Presencial',
  telefone: 'Telefone',
}

export const STATUS_LABEL: Record<InterviewStatus, string> = {
  agendada: 'Agendada',
  realizada: 'Realizada',
  cancelada: 'Cancelada',
}

function time(iso: string): number {
  return Date.parse(iso)
}

/** Entrevistas ativas (não arquivadas nem na lixeira). */
function live(interviews: readonly Interview[]): Interview[] {
  return interviews.filter((interview) => interview.state === 'active')
}

/** Agendadas a partir de agora, da mais próxima para a mais distante. */
export function upcomingInterviews(
  interviews: readonly Interview[],
  nowIso: string,
  limit = Number.POSITIVE_INFINITY,
): Interview[] {
  const now = time(nowIso)
  return live(interviews)
    .filter((interview) => interview.status === 'agendada' && time(interview.scheduledAt) >= now)
    .sort((a, b) => time(a.scheduledAt) - time(b.scheduledAt))
    .slice(0, limit)
}

/** Agendadas cujo horário já passou: pedem o registro do desfecho (realizada ou cancelada). */
export function interviewsNeedingOutcome(
  interviews: readonly Interview[],
  nowIso: string,
): Interview[] {
  const now = time(nowIso)
  return live(interviews)
    .filter((interview) => interview.status === 'agendada' && time(interview.scheduledAt) < now)
    .sort((a, b) => time(b.scheduledAt) - time(a.scheduledAt))
}

/** Com desfecho registrado, da mais recente para a mais antiga. */
export function pastInterviews(interviews: readonly Interview[]): Interview[] {
  return live(interviews)
    .filter((interview) => interview.status !== 'agendada')
    .sort((a, b) => time(b.scheduledAt) - time(a.scheduledAt))
}

/** Arquivadas, da mais recente para a mais antiga. */
export function archivedInterviews(interviews: readonly Interview[]): Interview[] {
  return interviews
    .filter((interview) => interview.state === 'archived')
    .sort((a, b) => time(b.scheduledAt) - time(a.scheduledAt))
}

/** Entrevistas de uma candidatura, em ordem cronológica. */
export function interviewsOfApplication(
  interviews: readonly Interview[],
  applicationId: string,
): Interview[] {
  return live(interviews)
    .filter((interview) => interview.applicationId === applicationId)
    .sort((a, b) => time(a.scheduledAt) - time(b.scheduledAt))
}

/**
 * Converte o valor de um campo datetime-local (AAAA-MM-DDTHH:MM, horário do aparelho) para instante
 * UTC. Devolve nulo quando o valor não é uma data válida.
 */
export function instantFromLocal(local: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local)
  if (!match) return null
  const [, y, mo, d, h, mi] = match.map(Number) as [number, number, number, number, number, number]
  const date = new Date(y, mo - 1, d, h, mi)
  // Date normaliza datas impossíveis (31 de fevereiro): confere que o dia e a hora foram mantidos.
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null
  return date.toISOString()
}

/** Instante UTC no formato do campo datetime-local, no horário do aparelho. */
export function localFromInstant(iso: string): string {
  const date = new Date(iso)
  const pad = (value: number): string => String(value).padStart(2, '0')
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}
