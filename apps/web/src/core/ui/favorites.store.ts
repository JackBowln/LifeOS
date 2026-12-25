import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * Telas favoritas (ADR-133). Ficam no aparelho (localStorage), não na conta: celular e computador
 * têm usos diferentes. Os ids são texto porque core/ não conhece os módulos; quem mostra
 * (app/navigation) descarta os que não existem.
 */
export const FAVORITES_KEY = 'lifeos.favorites.v1'
export const FAVORITES_MAX = 8
export const DEFAULT_FAVORITES: readonly string[] = ['today', 'tasks', 'notes', 'calendar', 'music']

/** Lista vazia é uma escolha válida; o que não for lista de textos volta ao padrão. */
export function parseFavorites(raw: string | null): string[] {
  try {
    const value: unknown = JSON.parse(raw ?? 'null')
    if (Array.isArray(value) && value.every((id) => typeof id === 'string'))
      return [...new Set<string>(value)].slice(0, FAVORITES_MAX)
  } catch {
    // Texto inválido: segue para o padrão.
  }
  return [...DEFAULT_FAVORITES]
}

function read(): string | null {
  try {
    return window.localStorage.getItem(FAVORITES_KEY)
  } catch {
    return null
  }
}

export const useFavoritesStore = defineStore('favorites', () => {
  const ids = ref(parseFavorites(read()))
  const editorOpen = ref(false)

  function set(next: readonly string[]): void {
    ids.value = [...new Set(next)].slice(0, FAVORITES_MAX)
    try {
      window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids.value))
    } catch {
      // Armazenamento bloqueado: a escolha vale só até recarregar.
    }
  }

  return { ids, editorOpen, set }
})
