import {
  APPLICATION_STAGES,
  CLOSED_STAGES,
  RESPONSE_STAGES,
  SENT_STAGES,
  resumeSearchKey,
  type Application,
  type ApplicationStage,
  type Resume,
  type WorkModel,
} from '@lifeos/contracts'
import { civilDaysBetween } from '@/core/organization/organization.logic'
import { addDaysTo } from '@/core/work/work.logic'

/**
 * Regras de candidaturas (ADR-048), sem efeitos colaterais. Datas são civis (AAAA-MM-DD) no fuso
 * do usuário: "hoje" chega de fora, então o cálculo não depende do fuso do navegador.
 */

/** Dias sem retorno até o follow-up aparecer. */
export const FOLLOW_UP_DAYS = 7

/** Janela da taxa de retorno: envios feitos nos últimos N dias. */
export const RATE_DAYS = 90

/** Etapas em que a candidatura espera resposta, e portanto podem pedir follow-up. */
const AWAITING_STAGES: readonly ApplicationStage[] = ['aplicada', 'aguardando']

export const WORK_MODEL_LABEL: Record<WorkModel, string> = {
  remoto: 'Remoto',
  hibrido: 'Híbrido',
  presencial: 'Presencial',
  indefinido: 'Não informado',
}

export const STAGE_LABEL: Record<ApplicationStage, string> = {
  salva: 'Salva',
  preparando: 'Preparando',
  aplicada: 'Aplicada',
  aguardando: 'Aguardando retorno',
  entrevista: 'Entrevista',
  tecnica: 'Teste técnico',
  proposta: 'Proposta',
  contratada: 'Contratada',
  rejeitada: 'Rejeitada',
  desistencia: 'Desisti',
}

export function isClosedStage(stage: ApplicationStage): boolean {
  return (CLOSED_STAGES as readonly string[]).includes(stage)
}

export function isSentStage(stage: ApplicationStage): boolean {
  return (SENT_STAGES as readonly string[]).includes(stage)
}

export function isResponseStage(stage: ApplicationStage): boolean {
  return (RESPONSE_STAGES as readonly string[]).includes(stage)
}

/** Dia de referência do follow-up: o último contato, ou o envio se ainda não houve contato. */
export function followUpAnchor(
  application: Pick<Application, 'lastContactAt' | 'appliedAt'>,
): string | null {
  return application.lastContactAt ?? application.appliedAt
}

/** Dias desde o último contato (ou o envio). Null quando a candidatura ainda não foi enviada. */
export function daysWithoutContact(
  application: Pick<Application, 'lastContactAt' | 'appliedAt'>,
  today: string,
): number | null {
  const anchor = followUpAnchor(application)
  return anchor ? civilDaysBetween(anchor, today) : null
}

/** Verdadeiro quando a candidatura está enviada, sem resposta, e já passou do prazo de follow-up. */
export function isFollowUpDue(
  application: Pick<Application, 'state' | 'stage' | 'lastContactAt' | 'appliedAt'>,
  today: string,
): boolean {
  if (application.state !== 'active') return false
  if (!(AWAITING_STAGES as readonly string[]).includes(application.stage)) return false
  const days = daysWithoutContact(application, today)
  return days !== null && days >= FOLLOW_UP_DAYS
}

/** Candidaturas com follow-up devido, da mais antiga para a mais recente. */
export function followUpsDue<T extends Application>(
  applications: readonly T[],
  today: string,
): T[] {
  return applications
    .filter((application) => isFollowUpDue(application, today))
    .sort((a, b) => (followUpAnchor(a) ?? '').localeCompare(followUpAnchor(b) ?? ''))
}

/** Candidaturas em aberto: ativas e ainda não encerradas. */
export function openApplications<T extends Application>(applications: readonly T[]): T[] {
  return applications.filter(
    (application) => application.state === 'active' && !isClosedStage(application.stage),
  )
}

/** Quantas candidaturas em aberto estão em cada etapa, na ordem do funil. */
export function funnel(
  applications: readonly Application[],
): { stage: ApplicationStage; count: number }[] {
  const counts = new Map<ApplicationStage, number>()
  for (const application of openApplications(applications)) {
    counts.set(application.stage, (counts.get(application.stage) ?? 0) + 1)
  }
  return APPLICATION_STAGES.map((stage) => ({ stage, count: counts.get(stage) ?? 0 }))
}

export interface ResponseRate {
  /** Candidaturas enviadas dentro da janela. */
  sent: number
  /** Dessas, quantas tiveram alguma resposta da empresa. */
  responded: number
  /** Percentual inteiro, ou null quando nada foi enviado na janela. */
  rate: number | null
}

/**
 * Taxa de retorno: entre as candidaturas enviadas nos últimos `days` dias (incluindo hoje), quantas
 * já tiveram resposta. Candidaturas arquivadas ou na lixeira não entram.
 */
export function responseRate(
  applications: readonly Application[],
  today: string,
  days: number = RATE_DAYS,
): ResponseRate {
  const start = addDaysTo(today, -(days - 1))
  const sent = applications.filter(
    (application) =>
      application.state === 'active' &&
      application.appliedAt !== null &&
      application.appliedAt >= start &&
      application.appliedAt <= today,
  )
  const responded = sent.filter((application) => isResponseStage(application.stage)).length
  return {
    sent: sent.length,
    responded,
    rate: sent.length === 0 ? null : Math.round((responded / sent.length) * 100),
  }
}

/** Número da próxima versão. Maiúsculas e acentos no nome não criam outra sequência. */
export function nextResumeNumber(resumes: readonly Resume[], title: string): number {
  const key = resumeSearchKey({ title })
  const numbers = resumes
    .filter((resume) => resumeSearchKey(resume) === key)
    .map((resume) => resume.number)
  return Math.max(0, ...numbers) + 1
}

export function resumeLabel(resume: Pick<Resume, 'title' | 'number'>): string {
  return `${resume.title} v${resume.number}`
}

/** Por nome e, em cada nome, da versão mais nova para a mais antiga. */
export function sortedResumes(resumes: readonly Resume[]): Resume[] {
  return [...resumes].sort(
    (a, b) => a.searchKey.localeCompare(b.searchKey, 'pt-BR') || b.number - a.number,
  )
}
