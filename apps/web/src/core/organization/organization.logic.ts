import { searchKeyOf, type Document, type Item } from '@lifeos/contracts'

/** Dias de calendário de `from` até `to` (negativo se `to` veio antes). Datas civis AAAA-MM-DD. */
export function civilDaysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number) as [number, number, number]
  const [ty, tm, td] = to.split('-').map(Number) as [number, number, number]
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000)
}

export type DocumentStatus =
  | { kind: 'sem-vencimento' }
  | { kind: 'vigente'; days: number }
  | { kind: 'vence-em-breve'; days: number }
  | { kind: 'vencido'; days: number }

/**
 * Situação de um documento em relação a hoje (ADR-043). "Vence em breve" vale quando há lembrete
 * e o vencimento cai dentro dele. Sem lembrete, o documento só aparece como vencido.
 */
export function documentStatus(
  document: Pick<Document, 'expiryDate' | 'reminderDays'>,
  today: string,
): DocumentStatus {
  if (!document.expiryDate) return { kind: 'sem-vencimento' }
  const days = civilDaysBetween(today, document.expiryDate)
  if (days < 0) return { kind: 'vencido', days: -days }
  if (document.reminderDays !== null && days <= document.reminderDays)
    return { kind: 'vence-em-breve', days }
  return { kind: 'vigente', days }
}

/** Texto do vencimento quando já passou ou está dentro do prazo de aviso; nulo fora disso. */
export function dueDetail(
  record: Pick<Document, 'expiryDate' | 'reminderDays'>,
  today: string,
): string | null {
  const status = documentStatus(record, today)
  if (status.kind !== 'vencido' && status.kind !== 'vence-em-breve') return null
  if (status.days === 0) return 'Vence hoje'
  const days = `${status.days} ${status.days === 1 ? 'dia' : 'dias'}`
  return status.kind === 'vencido' ? `Venceu há ${days}` : `Vence em ${days}`
}

export const DOCUMENT_STATUS_LABEL: Record<DocumentStatus['kind'], string> = {
  'sem-vencimento': 'Sem vencimento',
  vigente: 'Em dia',
  'vence-em-breve': 'Vence em breve',
  vencido: 'Vencido',
}

/** Verdadeiro quando a chave de busca contém todas as palavras da consulta (sem acento, sem caixa). */
/** Visão dos itens sem coleção. Não é id de coleção: é um filtro (ADR-066). */
export const UNFILED_VIEW = 'sem-colecao'

/** Endereço que abre o item em Coleções (ADR-111). */
export function itemLink(item: Pick<Item, 'id' | 'collectionId'>) {
  return {
    path: '/colecoes',
    query: { colecao: item.collectionId ?? UNFILED_VIEW, item: item.id },
  }
}

export function matchesSearch(searchKey: string, query: string): boolean {
  const words = searchKeyOf(query).split(' ').filter(Boolean)
  return words.every((word) => searchKey.includes(word))
}

export function byUpdatedDesc<T extends { updatedAt: string }>(items: T[]): T[] {
  return [...items].sort((a, b) =>
    a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0,
  )
}

/**
 * Campos de controle de um registro novo. Autoria vem do usuário autenticado, nunca do formulário.
 * O escopo diz se o registro é de um espaço (workspaceId) ou pessoal (ownerId).
 */
export function controlFieldsFor(
  scope: { workspaceId: string } | { ownerId: string },
  id: string,
  by: string,
  now: string,
): Record<string, unknown> {
  return {
    id,
    ...scope,
    state: 'active',
    createdBy: by,
    updatedBy: by,
    createdAt: now,
    updatedAt: now,
    version: 0,
    schemaVersion: 1,
    deletedAt: null,
  }
}
