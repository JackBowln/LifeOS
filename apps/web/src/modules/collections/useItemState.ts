import type { Item } from '@lifeos/contracts'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { useToastStore } from '@/core/ui/toast.store'

/** Lixeira e restauração de um item, com aviso e Desfazer. */
export function useItemState() {
  const organization = useOrganizationStore()
  const toast = useToastStore()

  async function trash(item: Item): Promise<void> {
    await toast.removeWithUndo(item, {
      store: organization,
      list: () => organization.items,
      remove: () => organization.setItemState(item, 'deleted'),
      restore: (latest) => organization.setItemState(latest, 'active'),
      removed: 'Item enviado para a lixeira.',
      restored: 'Item restaurado.',
    })
  }

  async function restore(item: Item): Promise<void> {
    const ok = await organization.setItemState(item, 'active')
    toast.show(
      ok
        ? { text: 'Item restaurado.' }
        : { text: organization.actionError ?? 'Não foi possível restaurar.', failed: true },
    )
  }

  return { trash, restore }
}
