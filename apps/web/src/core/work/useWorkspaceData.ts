import { watch } from 'vue'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useWorkStore } from './work.store'

/**
 * Liga os dados de trabalho ao espaço ativo: troca de espaço reabre as assinaturas,
 * e sair da conta (sem espaço ativo) encerra tudo.
 */
export function useWorkspaceData(): void {
  const spaces = useSpacesStore()
  const work = useWorkStore()
  watch(
    () => spaces.activeSpace?.id ?? null,
    (id) => {
      if (id) work.start(id)
      else work.stop()
    },
    { immediate: true },
  )
}
