import { describe, expect, it } from 'vitest'
import { SAVED_FILTERS_MAX, type SavedTaskFilter } from '@lifeos/contracts'
import { filtersOfSpace, removeFilter, saveFilter, type TaskScreenState } from './saved-filters'

const STATE: TaskScreenState = {
  view: 'table',
  query: 'conta',
  priority: 'high',
  projectId: null,
}

function filter(id: string, workspaceId = 'ws1'): SavedTaskFilter {
  return { id, name: `Filtro ${id}`, workspaceId, ...STATE }
}

describe('filtros salvos', () => {
  it('salva o estado atual com nome aparado e mantém o espaço', () => {
    const result = saveFilter([], {
      id: 'f1',
      name: '  Contas  ',
      workspaceId: 'ws1',
      state: STATE,
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.filters).toEqual([{ id: 'f1', name: 'Contas', workspaceId: 'ws1', ...STATE }])
  })

  it('recusa nome vazio com mensagem para o usuário', () => {
    const result = saveFilter([], { id: 'f1', name: '   ', workspaceId: 'ws1', state: STATE })
    expect(result).toEqual({ ok: false, error: 'Dê um nome ao filtro' })
  })

  it('recusa passar do limite de filtros salvos', () => {
    const full = Array.from({ length: SAVED_FILTERS_MAX }, (_, i) => filter(`f${i}`))
    const result = saveFilter(full, {
      id: 'extra',
      name: 'Extra',
      workspaceId: 'ws1',
      state: STATE,
    })
    expect(result.ok).toBe(false)
  })

  it('lista só os filtros do espaço ativo e remove pelo id', () => {
    const all = [filter('a', 'ws1'), filter('b', 'ws2'), filter('c', 'ws1')]
    expect(filtersOfSpace(all, 'ws1').map((item) => item.id)).toEqual(['a', 'c'])
    expect(filtersOfSpace(all, null)).toEqual([])
    expect(removeFilter(all, 'a').map((item) => item.id)).toEqual(['b', 'c'])
  })
})
