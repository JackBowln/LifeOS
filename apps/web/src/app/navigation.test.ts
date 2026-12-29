import { beforeEach, describe, expect, it, vi } from 'vitest'
import type * as EnvModule from '@/core/config/env'
import { createPinia, setActivePinia } from 'pinia'
import {
  DEFAULT_FAVORITES,
  FAVORITES_KEY,
  parseFavorites,
  useFavoritesStore,
} from '@/core/ui/favorites.store'
import { MODULES } from '@/modules/registry'
import { createActionsFor } from './create-actions'
import { barModules, favoriteModules, menuSections } from './navigation'

// Um módulo desligado por configuração, qualquer que seja o .env de quem roda.
vi.mock('@/core/config/env', async (original) => {
  const { env } = await original<typeof EnvModule>()
  return { env: { ...env, assistant: false } }
})

const idsOf = (modules: readonly { id: string }[]) => modules.map((m) => m.id)

describe('favoritas (ADR-133)', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('lê com tolerância: inválido volta ao padrão, repetido sai, passa de 8 corta', () => {
    for (const raw of [null, '', '{', '{}', '"notes"', '[1]', '["notes", null]'])
      expect(parseFavorites(raw), String(raw)).toEqual(DEFAULT_FAVORITES)
    expect(parseFavorites('[]')).toEqual([])
    expect(parseFavorites('["notes","notes","casa"]')).toEqual(['notes', 'casa'])
    expect(parseFavorites(JSON.stringify([...'abcdefghij']))).toHaveLength(8)
  })

  it('guarda a escolha no aparelho', () => {
    useFavoritesStore().set(['casa', 'music'])
    expect(localStorage.getItem(FAVORITES_KEY)).toBe('["casa","music"]')
    setActivePinia(createPinia())
    expect(useFavoritesStore().ids).toEqual(['casa', 'music'])
  })

  it('o padrão existe, e módulo desconhecido ou em breve fica de fora', () => {
    expect(idsOf(favoriteModules(DEFAULT_FAVORITES))).toEqual(DEFAULT_FAVORITES)
    expect(idsOf(favoriteModules(['assistant', 'antigo', 'casa']))).toEqual(['casa'])
    expect(idsOf(favoriteModules(['antigo']))).toEqual(DEFAULT_FAVORITES)
    expect(favoriteModules([])).toEqual([])
  })

  it('a barra usa as três primeiras, ou só o Hoje', () => {
    expect(idsOf(barModules(favoriteModules(DEFAULT_FAVORITES)))).toEqual([
      'today',
      'tasks',
      'notes',
    ])
    expect(idsOf(barModules([]))).toEqual(['today'])
  })

  it('o menu mostra cada módulo uma vez, com as favoritas primeiro', () => {
    const favorites = favoriteModules(['music', 'today'])
    const sections = menuSections(favorites)
    expect(idsOf(sections[0]!.modules)).toEqual(['music', 'today'])
    const all = sections.flatMap((section) => idsOf(section.modules))
    expect([...all].sort()).toEqual(idsOf(MODULES).sort())
    // Em Mais, o que já está na barra não se repete.
    expect(menuSections(favorites, barModules(favorites))[0]!.id).toBe('principal')
  })
})

describe('ações do + (ADR-133)', () => {
  it('leitor só vê o que grava na própria conta', () => {
    expect(createActionsFor('owner')).toHaveLength(7)
    expect(idsOf(createActionsFor('viewer'))).toEqual(['transaction', 'song'])
  })
})
