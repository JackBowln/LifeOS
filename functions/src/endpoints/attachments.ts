import { getFirestore } from 'firebase-admin/firestore'
import { onCall } from 'firebase-functions/v2/https'
import { AttachmentStorageInputSchema } from '@lifeos/contracts'
import {
  createAttachmentsService,
  type AttachmentsService,
} from '../application/attachments.service'
import { createAttachmentsStore } from '../infrastructure/attachments-store'
import { parseInput, REGION, requireCaller, run } from './callables'

let service: AttachmentsService | undefined

/** Serviço criado sob demanda, para que importar o módulo não toque no banco. */
function attachments(): AttachmentsService {
  service ??= createAttachmentsService(createAttachmentsStore(getFirestore()), () => new Date())
  return service
}

const callableOptions = { region: REGION } as const

/** Uso de anexos do espaço, para mostrar e conferir a cota antes do envio (ADR-077). */
export const attachmentStorageUsage = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(AttachmentStorageInputSchema, request.data)
  return run('attachmentStorageUsage', () => attachments().usage(input.workspaceId, caller.uid))
})

/** Remove do Storage os arquivos do espaço sem item, com mais de um dia (ADR-077). */
export const cleanupOrphanAttachments = onCall(callableOptions, (request) => {
  const caller = requireCaller(request)
  const input = parseInput(AttachmentStorageInputSchema, request.data)
  return run('cleanupOrphanAttachments', () => attachments().cleanup(input.workspaceId, caller.uid))
})
