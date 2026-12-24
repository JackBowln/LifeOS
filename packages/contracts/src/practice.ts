import { z } from 'zod'
import { CivilDateSchema, UtcInstantSchema } from './primitives'
import { PersonalRecordBaseSchema } from './organization'
import { searchKeyOf } from './work'

/**
 * Prática pessoal de leitura e violão (Fase 5, ADR-051). Itens e sessões ficam em users/{uid}, sem
 * espaço. Uma sessão registra minutos no dia; em leitura, também as páginas lidas. Progresso é
 * calculado a partir das sessões, nunca digitado à parte.
 */

export const PRACTICE_KINDS = ['leitura', 'violao'] as const
export type PracticeKind = (typeof PRACTICE_KINDS)[number]

export const PRACTICE_TITLE_MAX = 200
export const PRACTICE_NOTES_MAX = 2000
export const PRACTICE_NOTE_MAX = 500
export const PRACTICE_PAGES_MAX = 100_000
export const PRACTICE_MINUTES_MAX = 600
/** Uma semana inteira, em minutos. */
export const PRACTICE_GOAL_MAX = 10_080

export const PracticeGoalSchema = z
  .number('Informe a meta em minutos')
  .int('Use minutos inteiros')
  .min(1, 'Use pelo menos 1 minuto')
  .max(PRACTICE_GOAL_MAX, `Use até ${PRACTICE_GOAL_MAX} minutos por semana`)

/** Meta semanal em minutos por tipo de prática (ADR-125). Nulo: sem meta. */
export type PracticeGoals = Record<PracticeKind, number | null>

/** Metas vindas de uma fonte não confiável: valor inválido vira "sem meta". Nunca lança erro. */
export function normalizePracticeGoals(raw: unknown): PracticeGoals {
  const source = (raw ?? {}) as Record<string, unknown>
  const goal = (kind: PracticeKind) => PracticeGoalSchema.safeParse(source[kind]).data ?? null
  return { leitura: goal('leitura'), violao: goal('violao') }
}

export const PracticeItemDraftSchema = z
  .object({
    kind: z.enum(PRACTICE_KINDS),
    title: z
      .string()
      .trim()
      .min(1, 'Informe o título')
      .max(PRACTICE_TITLE_MAX, `Use até ${PRACTICE_TITLE_MAX} caracteres`),
    /** Total de páginas do livro. Só faz sentido em leitura; sem total, o progresso é só o acumulado. */
    totalPages: z
      .number()
      .int('Use um número inteiro de páginas')
      .min(1, 'Use pelo menos 1 página')
      .max(PRACTICE_PAGES_MAX, `Use até ${PRACTICE_PAGES_MAX} páginas`)
      .nullable()
      .default(null),
    /** Música guardada que se está praticando (ADR-125). Só em violão. */
    songId: z.string().min(1).nullable().default(null),
    notes: z
      .string()
      .max(PRACTICE_NOTES_MAX, `Use até ${PRACTICE_NOTES_MAX} caracteres`)
      .default(''),
  })
  .superRefine((draft, ctx) => {
    if (draft.kind === 'violao' && draft.totalPages !== null)
      ctx.addIssue({
        code: 'custom',
        path: ['totalPages'],
        message: 'Total de páginas só vale para leitura',
      })
    if (draft.kind === 'leitura' && draft.songId !== null)
      ctx.addIssue({
        code: 'custom',
        path: ['songId'],
        message: 'Música só vale para violão',
      })
  })
export type PracticeItemDraft = z.output<typeof PracticeItemDraftSchema>

export const PracticeItemSchema = PersonalRecordBaseSchema.extend({
  kind: z.enum(PRACTICE_KINDS),
  title: z.string().min(1).max(PRACTICE_TITLE_MAX),
  totalPages: z.number().int().min(1).max(PRACTICE_PAGES_MAX).nullable(),
  /** O padrão cobre itens gravados antes deste campo. */
  songId: z.string().min(1).nullable().default(null),
  notes: z.string().max(PRACTICE_NOTES_MAX),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type PracticeItem = z.infer<typeof PracticeItemSchema>

export function practiceItemSearchKey(draft: { title: string; notes: string }): string {
  return searchKeyOf(draft.title, draft.notes)
}

/** Sessão de prática. Páginas só entram em leitura; a loja confere isso com o tipo do item. */
export const PracticeSessionDraftSchema = z.object({
  itemId: z.string().min(1, 'Escolha o item'),
  date: CivilDateSchema,
  minutes: z
    .number()
    .int('Use minutos inteiros')
    .min(1, 'Informe pelo menos 1 minuto')
    .max(PRACTICE_MINUTES_MAX, `Use até ${PRACTICE_MINUTES_MAX} minutos por sessão`),
  pages: z
    .number()
    .int('Use um número inteiro de páginas')
    .min(0, 'Use zero ou mais páginas')
    .max(PRACTICE_PAGES_MAX, `Use até ${PRACTICE_PAGES_MAX} páginas`)
    .nullable()
    .default(null),
  note: z.string().max(PRACTICE_NOTE_MAX, `Use até ${PRACTICE_NOTE_MAX} caracteres`).default(''),
})
export type PracticeSessionDraft = z.input<typeof PracticeSessionDraftSchema>

export const PracticeSessionSchema = PersonalRecordBaseSchema.extend({
  itemId: z.string().min(1),
  date: CivilDateSchema,
  minutes: z.number().int().min(1).max(PRACTICE_MINUTES_MAX),
  pages: z.number().int().min(0).max(PRACTICE_PAGES_MAX).nullable(),
  note: z.string().max(PRACTICE_NOTE_MAX),
  searchKey: z.string(),
  deletedAt: UtcInstantSchema.nullable(),
})
export type PracticeSession = z.infer<typeof PracticeSessionSchema>

export function practiceSessionSearchKey(draft: { note: string }): string {
  return searchKeyOf(draft.note)
}
