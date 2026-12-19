import { httpsCallable } from 'firebase/functions'
import {
  AttachmentUsageSchema,
  CleanupAttachmentsResultSchema,
  type AttachmentUsage,
  type CleanupAttachmentsResult,
} from '@lifeos/contracts'
import { getFirebase } from '@/core/firebase/firebase'

/** Erro de cota ou limpeza: mensagem segura em PT-BR, sem detalhes de infraestrutura. */
const GENERIC = 'Não foi possível conferir o armazenamento agora. Tente de novo.'

/** Uso de anexos do espaço e a cota (ADR-077). Qualquer membro pode consultar. */
export async function fetchAttachmentUsage(workspaceId: string): Promise<AttachmentUsage> {
  const { functions } = getFirebase()
  try {
    const result = await httpsCallable<{ workspaceId: string }, unknown>(
      functions,
      'attachmentStorageUsage',
    )({ workspaceId })
    return AttachmentUsageSchema.parse(result.data)
  } catch {
    throw new Error(GENERIC)
  }
}

/** Remove os arquivos sem item há mais de um dia. Só owner e editor (ADR-077). */
export async function cleanupOrphanAttachments(
  workspaceId: string,
): Promise<CleanupAttachmentsResult> {
  const { functions } = getFirebase()
  try {
    const result = await httpsCallable<{ workspaceId: string }, unknown>(
      functions,
      'cleanupOrphanAttachments',
    )({ workspaceId })
    return CleanupAttachmentsResultSchema.parse(result.data)
  } catch {
    throw new Error(GENERIC)
  }
}
