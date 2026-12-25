import { DEFAULT_FAVORITES } from '@/core/ui/favorites.store'
import { MODULE_GROUPS, MODULES, getModule, isAvailable } from '@/modules/registry'
import type { ModuleDefinition } from '@/modules/registry'

const BAR_FAVORITES = 3

const known = (ids: readonly string[]): ModuleDefinition[] =>
  ids.flatMap((id) => {
    const module = getModule(id)
    return module && isAvailable(module) ? [module] : []
  })

/** Favoritas que existem e já funcionam, na ordem escolhida. Se nenhuma vale mais, o padrão. */
export function favoriteModules(ids: readonly string[]): ModuleDefinition[] {
  const found = known(ids)
  return found.length || !ids.length ? found : known(DEFAULT_FAVORITES)
}

/** Abas da barra do celular. Sem favoritas, sobra o Hoje. */
export function barModules(favorites: readonly ModuleDefinition[]): ModuleDefinition[] {
  return favorites.length ? favorites.slice(0, BAR_FAVORITES) : known(['today'])
}

/** Favoritas e depois os grupos, sem repetir módulo nem deixar grupo vazio. */
export function menuSections(
  favorites: readonly ModuleDefinition[],
  hidden: readonly ModuleDefinition[] = [],
): { id: string; label: string; modules: ModuleDefinition[] }[] {
  const taken = new Set([...favorites, ...hidden])
  return [
    { id: 'favoritas', label: 'Favoritas', modules: favorites.filter((m) => !hidden.includes(m)) },
    ...MODULE_GROUPS.map((group) => ({
      ...group,
      modules: MODULES.filter((m) => m.group === group.id && !taken.has(m)),
    })),
  ].filter((section) => section.modules.length > 0)
}

export function isInside(path: string, module: ModuleDefinition): boolean {
  return path === module.path || path.startsWith(`${module.path}/`)
}
