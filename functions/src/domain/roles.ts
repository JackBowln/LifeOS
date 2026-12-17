import type { WorkspaceRole } from '@lifeos/contracts'

/** Qualquer membro lê o espaço. `null` significa que o usuário não é membro. */
export function canRead(role: WorkspaceRole | null): boolean {
  return role !== null
}

/** Owner e editor criam e alteram registros; viewer apenas lê. */
export function canWriteRecords(role: WorkspaceRole | null): boolean {
  return role === 'owner' || role === 'editor'
}

/** Somente o owner convida, altera papéis e remove membros. */
export function canManageMembers(role: WorkspaceRole | null): boolean {
  return role === 'owner'
}
