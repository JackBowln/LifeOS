import {
  SAVED_FILTERS_MAX,
  SavedTaskFilterSchema,
  type Priority,
  type SavedTaskFilter,
  type TaskViewId,
} from '@lifeos/contracts'

/** Estado da tela de tarefas que um filtro salvo guarda. */
export interface TaskScreenState {
  view: TaskViewId
  query: string
  priority: 'all' | Priority
  projectId: string | null
}

export type SaveFilterResult =
  { ok: true; filters: SavedTaskFilter[] } | { ok: false; error: string }

/** Filtros salvos de um espaço. Cada filtro aponta para um espaço (workspaceId). */
export function filtersOfSpace(
  filters: SavedTaskFilter[],
  workspaceId: string | null,
): SavedTaskFilter[] {
  return workspaceId ? filters.filter((filter) => filter.workspaceId === workspaceId) : []
}

/** Acrescenta um filtro validado pelo contrato. Recusa nome vazio e o limite de filtros. */
export function saveFilter(
  filters: SavedTaskFilter[],
  input: { id: string; name: string; workspaceId: string; state: TaskScreenState },
): SaveFilterResult {
  if (filters.length >= SAVED_FILTERS_MAX) {
    return {
      ok: false,
      error: `Você pode salvar até ${SAVED_FILTERS_MAX} filtros. Remova um para salvar outro.`,
    }
  }
  const parsed = SavedTaskFilterSchema.safeParse({
    id: input.id,
    name: input.name,
    workspaceId: input.workspaceId,
    ...input.state,
  })
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Não foi possível salvar o filtro.',
    }
  }
  return { ok: true, filters: [...filters, parsed.data] }
}

export function removeFilter(filters: SavedTaskFilter[], id: string): SavedTaskFilter[] {
  return filters.filter((filter) => filter.id !== id)
}
