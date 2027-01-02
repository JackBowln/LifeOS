import type { CasaPersonLink, Invite, Member, Membership, Workspace } from '@lifeos/contracts'

/** Registro de auditoria. Nunca contém e-mail, token ou conteúdo de registro. */
export interface AuditEntry {
  action: string
  actorUid: string
  workspaceId: string | null
  targetUid: string | null
  at: string
  metadata: Record<string, string>
}

/** Operações disponíveis dentro de uma transação. Leituras devem vir antes das escritas. */
export interface SpaceTx {
  getWorkspace(id: string): Promise<Workspace | null>
  getMember(workspaceId: string, uid: string): Promise<Member | null>
  listMembers(workspaceId: string): Promise<Member[]>
  listMemberships(uid: string): Promise<Membership[]>
  getInvite(inviteId: string): Promise<Invite | null>
  /** Convites do espaço, em qualquer estado (inclui expirados; quem chama filtra pela validade). */
  listInvites(workspaceId: string): Promise<(Invite & { id: string })[]>

  /** Pessoa da Casa do espaço, ou nulo quando não existe. */
  getCasaPerson(workspaceId: string, personId: string): Promise<{ active: boolean } | null>
  getCasaLink(workspaceId: string, personId: string): Promise<CasaPersonLink | null>
  /** Vínculo da conta no espaço: no máximo um. */
  findCasaLinkOf(workspaceId: string, uid: string): Promise<CasaPersonLink | null>

  /** Folgas e dias de trabalho que a pessoa registrou no espaço. */
  listScheduleIdsOf(workspaceId: string, uid: string): Promise<string[]>

  setWorkspace(workspace: Workspace): void
  /** Só o documento: o conteúdo sai antes, com `purge`. */
  deleteWorkspace(id: string): void
  setMember(workspaceId: string, member: Member): void
  deleteMember(workspaceId: string, uid: string): void
  setMembership(uid: string, membership: Membership): void
  deleteMembership(uid: string, workspaceId: string): void
  setInvite(inviteId: string, invite: Invite): void
  deleteInvite(inviteId: string): void
  setCasaLink(link: CasaPersonLink): void
  deleteCasaLink(workspaceId: string, personId: string): void
  deleteScheduleEntry(workspaceId: string, entryId: string): void
  addAudit(entry: AuditEntry): void
  /**
   * Auditoria do espaço, da mais recente para a mais antiga, depois do registro `after`.
   * Nulo quando `after` não é deste espaço.
   */
  listAudit(
    workspaceId: string,
    max: number,
    after?: string,
  ): Promise<(AuditEntry & { id: string })[] | null>
}

/** Porta de persistência dos espaços. Implementada pelo Firestore e por memória (testes). */
export interface SpaceStore {
  transaction<T>(work: (tx: SpaceTx) => Promise<T>): Promise<T>
  /**
   * Apaga o conteúdo do espaço, dentro e fora dele: registros, anexos, links públicos e índice do
   * assistente. Mantém o espaço e os membros. Pode ser repetido depois de uma falha.
   */
  purge(workspaceId: string): Promise<void>
}
