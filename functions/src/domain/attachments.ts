/**
 * Regras puras da limpeza de anexos (ADR-077). Sem Firebase: a porta do serviço entrega os objetos.
 */

/** Um arquivo do Storage, só com o que a limpeza usa. */
export interface StoredObject {
  name: string
  size: number
  created: Date
}

/**
 * Upload em andamento ou formulário aberto ainda não salvo: o arquivo é tratado como órfão só depois
 * deste tempo. Ainda é uma janela: quem deixa um formulário aberto por mais de um dia pode perder o anexo.
 */
export const ORPHAN_MIN_AGE_MS = 24 * 60 * 60 * 1000

/** Id do anexo no caminho `workspaces/{ws}/attachments/{id}/...`. Nulo quando o caminho não segue o formato. */
export function attachmentIdOf(name: string): string | null {
  const parts = name.split('/')
  return parts.length >= 5 && parts[0] === 'workspaces' && parts[2] === 'attachments' && parts[3]
    ? parts[3]
    : null
}

export function usedBytes(objects: StoredObject[]): number {
  return objects.reduce((sum, object) => sum + object.size, 0)
}

/** Arquivos sem item que os referencie e com idade suficiente. Os demais ficam. */
export function orphanObjects(
  objects: StoredObject[],
  referenced: ReadonlySet<string>,
  now: Date,
): StoredObject[] {
  return objects.filter((object) => {
    const id = attachmentIdOf(object.name)
    if (id === null || referenced.has(id)) return false
    return now.getTime() - object.created.getTime() >= ORPHAN_MIN_AGE_MS
  })
}
