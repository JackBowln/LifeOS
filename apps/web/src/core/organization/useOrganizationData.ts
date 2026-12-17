import { watch } from 'vue'
import { useAuthStore } from '@/core/auth/auth.store'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useOrganizationStore } from './organization.store'

/**
 * Liga a organização pessoal ao contexto: notas e coleções seguem o espaço ativo; diário e
 * documentos seguem a conta. Sair da conta encerra tudo.
 */
export function useOrganizationData(): void {
  const auth = useAuthStore()
  const spaces = useSpacesStore()
  const organization = useOrganizationStore()
  watch(
    () => spaces.activeSpace?.id ?? null,
    (id) => {
      if (id) organization.startWorkspace(id)
      else organization.stopWorkspace()
    },
    { immediate: true },
  )
  watch(
    () => auth.user?.uid ?? null,
    (uid) => {
      if (uid) organization.startPersonal(uid)
      else organization.stopPersonal()
    },
    { immediate: true },
  )
}
