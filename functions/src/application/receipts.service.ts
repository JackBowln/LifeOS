import {
  RECEIPT_MAX_BYTES,
  RECEIPT_MONTHLY_CALL_CAP,
  type ReadReceiptInput,
  type ReceiptDraft,
  type WorkspaceRole,
} from '@lifeos/contracts'
import { DomainError } from '../domain/errors'
import { parseReceiptText } from '../domain/receipt-parser'

/** Portas: o Firestore implementa; os testes usam um falso. */
export interface ReceiptsStore {
  role(workspaceId: string, uid: string): Promise<WorkspaceRole | null>
  /** Reserva uma leitura no mês, de forma atômica. Devolve false quando o teto já foi atingido. */
  reserveCall(yearMonth: string, cap: number): Promise<boolean>
}

/** Porta do Cloud Vision: devolve o texto da foto, sem interpretar. */
export interface VisionReader {
  readText(imageBase64: string): Promise<string>
}

export interface ReceiptsService {
  read(input: ReadReceiptInput, uid: string): Promise<ReceiptDraft>
}

export interface ReceiptsDeps {
  store: ReceiptsStore
  vision: VisionReader
  now: () => Date
  /** Teto mensal de leituras; o padrão é o do contrato. */
  cap?: number
}

const SIGNATURES: Record<ReadReceiptInput['mimeType'], readonly number[]> = {
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47],
}

/** Confere o conteúdo real do arquivo, não só o tipo declarado pelo navegador. */
function hasSignature(bytes: Buffer, mimeType: ReadReceiptInput['mimeType']): boolean {
  const signature = SIGNATURES[mimeType]
  return signature.every((byte, index) => bytes[index] === byte)
}

export function createReceiptsService(deps: ReceiptsDeps): ReceiptsService {
  const cap = deps.cap ?? RECEIPT_MONTHLY_CALL_CAP

  return {
    async read(input, uid) {
      // Ler uma nota gasta cota paga e grava rascunho: só owner e editor podem.
      const role = await deps.store.role(input.workspaceId, uid)
      if (role === null || role === 'viewer') throw new DomainError('space.forbidden')

      const bytes = Buffer.from(input.imageBase64, 'base64')
      if (bytes.length === 0 || bytes.length > RECEIPT_MAX_BYTES) {
        throw new DomainError('receipt.invalid_image')
      }
      if (!hasSignature(bytes, input.mimeType)) throw new DomainError('receipt.invalid_image')

      // Reserva antes de chamar o Google: uma falha conta como leitura, por segurança.
      const yearMonth = deps.now().toISOString().slice(0, 7)
      const reserved = await deps.store.reserveCall(yearMonth, cap)
      if (!reserved) throw new DomainError('receipt.quota_exceeded')

      const text = await deps.vision.readText(input.imageBase64)
      return parseReceiptText(text)
    },
  }
}
