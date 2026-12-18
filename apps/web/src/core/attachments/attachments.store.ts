import { defineStore } from 'pinia'
import type { UploadTask } from 'firebase/storage'
import { ref } from 'vue'
import { ATTACHMENTS_PER_FIELD_MAX, attachmentPath, type Attachment } from '@lifeos/contracts'
import { newRecordId } from '@/core/work/work.repo'
import { attachmentName, checkAttachmentFile, type AttachmentKind } from './attachment-files'
import { stripImageMetadata } from './attachment-image'
import { removeAttachment, startUpload } from './attachments.repo'

/**
 * Envios de anexos em andamento (ADR-063). Cada envio tem uma linha na tela: progresso, cancelar e
 * tentar de novo. Ao terminar, o anexo vai para o campo do formulário pelo callback `onDone`.
 * Nada é dado como enviado antes da confirmação do Storage.
 */

export type UploadStatus = 'uploading' | 'failed' | 'canceled'

export interface UploadEntry {
  id: string
  fieldKey: string
  name: string
  status: UploadStatus
  progress: number
  message: string | null
  // Dados para tentar de novo.
  workspaceId: string
  attachmentId: string
  path: string
  blob: Blob
  contentType: string
  onDone: (attachment: Attachment) => void
  task: UploadTask | null
}

export const STORAGE_UNAVAILABLE_MESSAGE =
  'Não foi possível enviar o arquivo agora. Confira o armazenamento de arquivos do projeto e tente de novo. O cadastro textual continua disponível.'
const PERMISSION_MESSAGE = 'Você não tem permissão para enviar arquivos neste espaço.'

function messageOf(error: unknown): string {
  return isCode(error, 'storage/unauthorized') ? PERMISSION_MESSAGE : STORAGE_UNAVAILABLE_MESSAGE
}

function isCode(error: unknown, code: string): boolean {
  return error instanceof Error && 'code' in error && error.code === code
}

export const useAttachmentsStore = defineStore('attachments', () => {
  const uploads = ref<UploadEntry[]>([])

  function patch(id: string, values: Partial<UploadEntry>): void {
    const entry = uploads.value.find((item) => item.id === id)
    if (entry) Object.assign(entry, values)
  }

  function run(entry: UploadEntry): void {
    patch(entry.id, { status: 'uploading', progress: 0, message: null })
    let started: ReturnType<typeof startUpload>
    try {
      started = startUpload(entry.path, entry.blob, entry.contentType, (progress) =>
        patch(entry.id, { progress }),
      )
    } catch (error) {
      // Sem bucket ou sem Storage habilitado, o erro sai aqui, antes de qualquer envio.
      patch(entry.id, { status: 'failed', task: null, message: messageOf(error) })
      return
    }
    const { task, done } = started
    patch(entry.id, { task })
    done.then(
      () => {
        const attachment: Attachment = {
          id: entry.attachmentId,
          name: entry.name,
          contentType: entry.contentType,
          size: entry.blob.size,
          path: entry.path,
          uploadedAt: new Date().toISOString(),
        }
        // Se o formulário foi descartado durante o envio, o arquivo não tem para onde ir.
        const wanted = uploads.value.some((item) => item.id === entry.id)
        uploads.value = uploads.value.filter((item) => item.id !== entry.id)
        if (wanted) entry.onDone(attachment)
        else void discardFile(entry.path)
      },
      (error: unknown) => {
        if (isCode(error, 'storage/canceled')) {
          patch(entry.id, { status: 'canceled', task: null, message: 'Envio cancelado.' })
        } else {
          patch(entry.id, { status: 'failed', task: null, message: messageOf(error) })
        }
      },
    )
  }

  /**
   * Confere e começa o envio. Retorna a mensagem de erro de validação, ou nulo quando o envio
   * começou. Imagens são regravadas antes, para tirar os metadados.
   */
  async function add(input: {
    workspaceId: string
    fieldKey: string
    kind: AttachmentKind
    file: File
    count: number
    onDone: (attachment: Attachment) => void
  }): Promise<string | null> {
    if (input.count >= ATTACHMENTS_PER_FIELD_MAX) {
      return `Use até ${ATTACHMENTS_PER_FIELD_MAX} arquivos neste campo.`
    }
    const bytes = new Uint8Array(await input.file.arrayBuffer())
    const check = checkAttachmentFile(input.kind, input.file, bytes)
    if (!check.ok) return check.message

    let blob: Blob
    try {
      blob = check.contentType.startsWith('image/')
        ? await stripImageMetadata(new Blob([bytes], { type: check.contentType }))
        : new Blob([bytes], { type: check.contentType })
    } catch {
      return 'Não foi possível ler esta imagem. Tente outro arquivo.'
    }

    const name = attachmentName(input.file.name)
    const attachmentId = newRecordId()
    const entry: UploadEntry = {
      id: newRecordId(),
      fieldKey: input.fieldKey,
      name,
      status: 'uploading',
      progress: 0,
      message: null,
      workspaceId: input.workspaceId,
      attachmentId,
      path: attachmentPath(input.workspaceId, attachmentId, name),
      blob,
      contentType: blob.type || check.contentType,
      onDone: input.onDone,
      task: null,
    }
    uploads.value = [...uploads.value, entry]
    run(entry)
    return null
  }

  function retry(id: string): void {
    const entry = uploads.value.find((item) => item.id === id)
    if (entry && entry.status !== 'uploading') run(entry)
  }

  function cancel(id: string): void {
    const entry = uploads.value.find((item) => item.id === id)
    if (!entry) return
    if (entry.task) entry.task.cancel()
    else patch(id, { status: 'canceled', message: 'Envio cancelado.' })
  }

  /**
   * Cancela envios em andamento e tira as linhas da tela. Anexos já no campo não são tocados: quem
   * decide mantê-los ou apagá-los é o formulário.
   */
  function discardPending(fieldKey?: string): void {
    const affected = uploads.value.filter(
      (item) => fieldKey === undefined || item.fieldKey === fieldKey,
    )
    for (const entry of affected) entry.task?.cancel()
    uploads.value = uploads.value.filter((item) => !affected.includes(item))
  }

  /** Remove um arquivo do Storage, ignorando erro de rede (o item fica sem o anexo de qualquer jeito). */
  async function discardFile(path: string): Promise<void> {
    try {
      await removeAttachment(path)
    } catch {
      // Órfão: fica no Storage até uma limpeza futura (ADR-063).
    }
  }

  /** Tira da tela uma linha que falhou ou foi cancelada. Não toca em arquivo já salvo. */
  function dismiss(id: string): void {
    const entry = uploads.value.find((item) => item.id === id)
    entry?.task?.cancel()
    uploads.value = uploads.value.filter((item) => item.id !== id)
  }

  return { uploads, add, retry, cancel, dismiss, discardPending, discardFile }
})
