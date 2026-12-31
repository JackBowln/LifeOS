import type { CasaPurchase, SavePurchaseInput } from '@lifeos/contracts'

/** JSON com chaves em ordem: o Firestore não preserva a ordem das chaves de um mapa. */
function stable(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) =>
    inner && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : 1)))
      : inner,
  )
}

/** Falso quando o servidor devolveu uma gravação anterior, com dados diferentes dos enviados. */
export function isSamePurchase(input: SavePurchaseInput, saved: CasaPurchase): boolean {
  const { purchaseId, ...rest } = input
  // A versão aberta e a lista concluída orientam o servidor; não fazem parte da compra.
  delete rest.baseVersion
  delete rest.listId
  delete rest.shoppingItemIds
  const sent: Omit<typeof rest, 'baseVersion' | 'listId' | 'shoppingItemIds'> = rest
  const stored = Object.fromEntries(
    Object.keys(sent).map((key) => [key, saved[key as keyof typeof sent]]),
  )
  return purchaseId === saved.id && stable(sent) === stable(stored)
}
