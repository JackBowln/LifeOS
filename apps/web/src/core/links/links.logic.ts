import type { RouteLocationRaw } from 'vue-router'
import type {
  Collection,
  Document,
  DocumentLink,
  Item,
  LinkEnd,
  MindMap,
  Note,
  Project,
  RecordLink,
  Task,
  Trip,
} from '@lifeos/contracts'
import { noteName } from '@/core/notes/note-draft'
import { itemLink, matchesSearch } from '@/core/organization/organization.logic'

/** Vínculos entre módulos (ADR-141). Funções puras sobre o que as regras já deixaram ler. */

export const LINK_KIND_LABEL: Record<LinkEnd['kind'], string> = {
  documents: 'Documento, só você vê',
  items: 'Item de coleção',
  mindMaps: 'Mapa mental',
  notes: 'Nota',
  projects: 'Projeto',
  tasks: 'Tarefa',
  trips: 'Viagem',
}

export interface LinkSource {
  tasks: Task[]
  projects: Project[]
  notes: Note[]
  items: Item[]
  collections: Collection[]
  trips: Trip[]
  mindMaps: MindMap[]
  /** Da própria pessoa, não do espaço (ADR-178). */
  documents: Document[]
}

export interface LinkTarget extends LinkEnd {
  title: string
  searchKey: string
  to: RouteLocationRaw
}

/** Registros ativos que têm tela onde abrir. */
export function linkTargets(source: LinkSource): LinkTarget[] {
  const collections = new Set(
    source.collections.filter((entry) => entry.state === 'active').map((entry) => entry.id),
  )
  const of = <T extends { id: string; state: string; searchKey: string }>(
    kind: LinkEnd['kind'],
    records: T[],
    title: (record: T) => string,
    to: (record: T) => RouteLocationRaw,
  ): LinkTarget[] =>
    records
      .filter((record) => record.state === 'active')
      .map((record) => ({
        kind,
        id: record.id,
        title: title(record),
        searchKey: record.searchKey,
        to: to(record),
      }))
  const page = (path: string, param: string) => (record: { id: string }) => ({
    path,
    query: { [param]: record.id },
  })
  const named = (record: { title: string }) => record.title
  // Item de coleção que está na lixeira não tem tela onde abrir.
  const items = source.items.filter(
    (item) => item.collectionId === null || collections.has(item.collectionId),
  )
  return [
    ...of('tasks', source.tasks, named, page('/tarefas', 'tarefa')),
    ...of('projects', source.projects, named, page('/projetos', 'projeto')),
    ...of('notes', source.notes, noteName, page('/notas', 'nota')),
    ...of('items', items, named, itemLink),
    ...of('trips', source.trips, named, page('/viagens', 'viagem')),
    ...of('mindMaps', source.mindMaps, named, page('/mapas-mentais', 'mapa')),
    ...of('documents', source.documents, named, page('/documentos', 'documento')),
  ]
}

const isSame = (one: LinkEnd, other: LinkEnd) => one.kind === other.kind && one.id === other.id

/** A outra ponta de cada vínculo do registro, de qualquer lado em que ele esteja. */
export function otherEnds(record: LinkEnd, links: (RecordLink | DocumentLink)[]): LinkEnd[] {
  return links.flatMap(({ a, b }) => (isSame(a, record) ? [b] : isSame(b, record) ? [a] : []))
}

/** Registros vinculados, por tipo e título. O que está na lixeira ou não pode ser lido fica de fora. */
export function linkedTargets(ends: LinkEnd[], targets: LinkTarget[]): LinkTarget[] {
  return targets
    .filter((target) => ends.some((end) => isSame(end, target)))
    .sort(
      (a, b) =>
        LINK_KIND_LABEL[a.kind].localeCompare(LINK_KIND_LABEL[b.kind], 'pt-BR') ||
        a.title.localeCompare(b.title, 'pt-BR'),
    )
}

/** O que a busca oferece para vincular: outro módulo, ainda sem vínculo. */
export function linkCandidates(
  record: LinkEnd,
  ends: LinkEnd[],
  targets: LinkTarget[],
  query: string,
): LinkTarget[] {
  if (query.trim() === '') return []
  return targets.filter(
    (target) =>
      target.kind !== record.kind &&
      matchesSearch(target.searchKey, query) &&
      !ends.some((end) => isSame(end, target)),
  )
}
