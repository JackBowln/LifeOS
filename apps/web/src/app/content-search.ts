import type { RouteLocationRaw } from 'vue-router'
import {
  searchKeyOf,
  type Attachment,
  type Collection,
  type Document,
  type Item,
  type Note,
  type Task,
} from '@lifeos/contracts'
import { noteName } from '@/core/notes/note-draft'
import { byUpdatedDesc, matchesSearch } from '@/core/organization/organization.logic'
import { STATUS_LABEL } from '@/core/work/work.logic'

/** Busca de conteúdo da paleta (ADR-111). Funções puras sobre o que as regras já deixaram ler. */
export const CONTENT_KINDS = ['note', 'task', 'file', 'document', 'item'] as const
export type ContentKind = (typeof CONTENT_KINDS)[number]

export const CONTENT_LABEL: Record<ContentKind, { one: string; many: string }> = {
  note: { one: 'Nota', many: 'Notas' },
  task: { one: 'Tarefa', many: 'Tarefas' },
  file: { one: 'Arquivo', many: 'Arquivos' },
  document: { one: 'Documento', many: 'Documentos' },
  item: { one: 'Item', many: 'Itens' },
}

export interface ContentSource {
  notes: Note[]
  tasks: Task[]
  documents: Document[]
  items: Item[]
  collections: Collection[]
}

/** Espaço ativo e conta de quem busca. */
export interface ContentAccess {
  workspaceId: string | null
  uid: string | null
}

export interface ContentResult {
  id: string
  kind: ContentKind
  label: string
  /** Onde está: coluna da tarefa, coleção do item ou registro que guarda o arquivo. */
  detail: string
  to: RouteLocationRaw
}

/** Em "Tudo", poucos de cada tipo; com um tipo escolhido, até o limite da lista. */
export const PER_KIND = 5
export const PER_FILTER = 50

/** Só entra registro ativo do espaço aberto ou da própria conta, mesmo que a lista traga outro. */
function canSee(
  record: { state: string } & ({ workspaceId: string } | { ownerId: string }),
  access: ContentAccess,
): boolean {
  if (record.state !== 'active') return false
  return 'workspaceId' in record
    ? record.workspaceId === access.workspaceId
    : record.ownerId === access.uid
}

function attachmentsOf(item: Item): Attachment[] {
  return [
    ...item.photos,
    ...Object.values(item.values).flatMap((value) => (Array.isArray(value) ? value : [])),
  ]
}

function resultsOf(
  kind: ContentKind,
  source: ContentSource,
  access: ContentAccess,
  query: string,
): ContentResult[] {
  const pick = <T extends Parameters<typeof canSee>[0] & { updatedAt: string }>(list: T[]): T[] =>
    byUpdatedDesc(list.filter((record) => canSee(record, access)))

  if (kind === 'note')
    return pick(source.notes)
      .filter((note) => matchesSearch(note.searchKey, query))
      .map((note) => ({
        id: note.id,
        kind,
        label: noteName(note),
        detail: note.tags.map((tag) => `#${tag}`).join(' '),
        to: { path: '/notas', query: { nota: note.id } },
      }))

  const toTask = (task: Task) => ({ path: '/tarefas', query: { tarefa: task.id } })
  if (kind === 'task')
    return pick(source.tasks)
      .filter((task) => matchesSearch(task.searchKey, query))
      .map((task) => ({
        id: task.id,
        kind,
        label: task.title,
        detail: STATUS_LABEL[task.status],
        to: toTask(task),
      }))

  if (kind === 'document')
    return pick(source.documents)
      .filter((document) => matchesSearch(document.searchKey, query))
      .map((document) => ({
        id: document.id,
        kind,
        label: document.title,
        detail: document.holder,
        to: { path: '/documentos', query: { documento: document.id } },
      }))

  // Item de coleção que está na lixeira não tem tela onde abrir.
  const collections = new Map(pick(source.collections).map((entry) => [entry.id, entry.name]))
  const items = pick(source.items).filter(
    (item) => item.collectionId === null || collections.has(item.collectionId),
  )
  const toItem = (item: Item) => ({
    path: '/colecoes',
    query: { ...(item.collectionId ? { colecao: item.collectionId } : {}), item: item.id },
  })
  if (kind === 'item')
    return items
      .filter((item) => matchesSearch(item.searchKey, query))
      .map((item) => ({
        id: item.id,
        kind,
        label: item.title,
        detail: (item.collectionId && collections.get(item.collectionId)) || 'Sem coleção',
        to: toItem(item),
      }))

  const files = [
    ...items.flatMap((item) =>
      attachmentsOf(item).map((file) => ({ file, detail: item.title, to: toItem(item) })),
    ),
    ...pick(source.tasks).flatMap((task) =>
      task.cover ? [{ file: task.cover, detail: task.title, to: toTask(task) }] : [],
    ),
  ]
  return files
    .filter(({ file, detail }) => matchesSearch(searchKeyOf(file.name, detail), query))
    .map(({ file, detail, to }) => ({ id: file.id, kind, label: file.name, detail, to }))
}

/** Resultados com o termo no nome antes dos que só o têm no texto. `total` conta os que não couberam. */
export function searchContent(
  source: ContentSource,
  access: ContentAccess,
  query: string,
  filter: ContentKind | 'all',
): { results: ContentResult[]; total: number } {
  const kinds = filter === 'all' ? CONTENT_KINDS : [filter]
  const limit = filter === 'all' ? PER_KIND : PER_FILTER
  let total = 0
  const results = kinds.flatMap((kind) => {
    const found = resultsOf(kind, source, access, query)
    total += found.length
    const inName = found.filter((entry) => matchesSearch(searchKeyOf(entry.label), query))
    const names = new Set(inName)
    return [...inName, ...found.filter((entry) => !names.has(entry))].slice(0, limit)
  })
  return { results, total }
}
