import { z } from 'zod'
import { CivilDateSchema, UtcInstantSchema } from './primitives'
import { PersonalRecordBaseSchema } from './organization'
import { searchKeyOf } from './work'

/**
 * Candidaturas de emprego (Fase 5, ADR-048). Ficam em users/{uid}, privadas. O app só registra o
 * que a pessoa fez e o que aconteceu: não envia nada para empresas e não estima salário.
 */

/** Etapas do funil, na ordem em que aparecem. */
export const APPLICATION_STAGES = [
  'salva',
  'preparando',
  'aplicada',
  'aguardando',
  'entrevista',
  'tecnica',
  'proposta',
  'contratada',
  'rejeitada',
  'desistencia',
] as const
export type ApplicationStage = (typeof APPLICATION_STAGES)[number]

/** Etapas em que a candidatura já foi enviada: exigem a data do envio. */
export const SENT_STAGES = [
  'aplicada',
  'aguardando',
  'entrevista',
  'tecnica',
  'proposta',
  'contratada',
  'rejeitada',
] as const

/** Etapas em que a empresa respondeu depois do envio. Entram na taxa de retorno. */
export const RESPONSE_STAGES = [
  'entrevista',
  'tecnica',
  'proposta',
  'contratada',
  'rejeitada',
] as const

/** Etapas encerradas: saem do follow-up e do funil em aberto. */
export const CLOSED_STAGES = ['contratada', 'rejeitada', 'desistencia'] as const

export const WORK_MODELS = ['remoto', 'hibrido', 'presencial', 'indefinido'] as const
export type WorkModel = (typeof WORK_MODELS)[number]

export const APPLICATION_COMPANY_MAX = 120
export const APPLICATION_ROLE_MAX = 120
export const APPLICATION_URL_MAX = 500
export const APPLICATION_LOCATION_MAX = 120
export const APPLICATION_SALARY_MAX = 120
export const APPLICATION_CONTACT_MAX = 120
export const APPLICATION_NOTES_MAX = 2000

/** Endereço opcional: vazio ou http(s), para nunca virar link com outro esquema. */
export const HttpUrlSchema = z
  .string()
  .trim()
  .max(APPLICATION_URL_MAX, `Use até ${APPLICATION_URL_MAX} caracteres`)
  .refine((value) => value === '' || /^https?:\/\/[^\s/?#]+\S*$/i.test(value), {
    message: 'Use um endereço que comece com http:// ou https://',
  })

export const ApplicationDraftSchema = z
  .object({
    company: z
      .string()
      .trim()
      .min(1, 'Informe a empresa')
      .max(APPLICATION_COMPANY_MAX, `Use até ${APPLICATION_COMPANY_MAX} caracteres`),
    role: z
      .string()
      .trim()
      .min(1, 'Informe a vaga')
      .max(APPLICATION_ROLE_MAX, `Use até ${APPLICATION_ROLE_MAX} caracteres`),
    url: HttpUrlSchema.default(''),
    location: z
      .string()
      .trim()
      .max(APPLICATION_LOCATION_MAX, `Use até ${APPLICATION_LOCATION_MAX} caracteres`)
      .default(''),
    workModel: z.enum(WORK_MODELS).default('indefinido'),
    /** Texto livre, como está na vaga. Nunca é estimado pelo app. */
    salaryText: z
      .string()
      .trim()
      .max(APPLICATION_SALARY_MAX, `Use até ${APPLICATION_SALARY_MAX} caracteres`)
      .default(''),
    contact: z
      .string()
      .trim()
      .max(APPLICATION_CONTACT_MAX, `Use até ${APPLICATION_CONTACT_MAX} caracteres`)
      .default(''),
    stage: z.enum(APPLICATION_STAGES).default('salva'),
    appliedAt: CivilDateSchema.nullable().default(null),
    lastContactAt: CivilDateSchema.nullable().default(null),
    /** Versão do currículo enviada (ADR-118). */
    resumeId: z.string().min(1).max(128).nullable().default(null),
    notes: z
      .string()
      .max(APPLICATION_NOTES_MAX, `Use até ${APPLICATION_NOTES_MAX} caracteres`)
      .default(''),
  })
  .superRefine((draft, ctx) => {
    const sent = (SENT_STAGES as readonly string[]).includes(draft.stage)
    if (sent && !draft.appliedAt)
      ctx.addIssue({
        code: 'custom',
        path: ['appliedAt'],
        message: 'Informe a data do envio para esta etapa',
      })
    if (draft.appliedAt && draft.lastContactAt && draft.lastContactAt < draft.appliedAt)
      ctx.addIssue({
        code: 'custom',
        path: ['lastContactAt'],
        message: 'O contato deve ser depois do envio',
      })
    if (!draft.appliedAt && draft.lastContactAt)
      ctx.addIssue({
        code: 'custom',
        path: ['lastContactAt'],
        message: 'Informe a data do envio antes do contato',
      })
  })
export type ApplicationDraft = z.output<typeof ApplicationDraftSchema>

export const ApplicationSchema = PersonalRecordBaseSchema.extend({
  company: z.string().min(1).max(APPLICATION_COMPANY_MAX),
  role: z.string().min(1).max(APPLICATION_ROLE_MAX),
  url: z.string().max(APPLICATION_URL_MAX),
  location: z.string().max(APPLICATION_LOCATION_MAX),
  workModel: z.enum(WORK_MODELS),
  salaryText: z.string().max(APPLICATION_SALARY_MAX),
  contact: z.string().max(APPLICATION_CONTACT_MAX),
  stage: z.enum(APPLICATION_STAGES),
  appliedAt: CivilDateSchema.nullable(),
  lastContactAt: CivilDateSchema.nullable(),
  /** Ausente nas candidaturas anteriores ao ADR-118. */
  resumeId: z.string().min(1).max(128).nullable().optional(),
  notes: z.string().max(APPLICATION_NOTES_MAX),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type Application = z.infer<typeof ApplicationSchema>

export function applicationSearchKey(
  draft: Pick<ApplicationDraft, 'company' | 'role' | 'location' | 'notes'>,
): string {
  return searchKeyOf(draft.company, draft.role, draft.location, draft.notes)
}
