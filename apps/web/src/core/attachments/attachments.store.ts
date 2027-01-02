import { defineStore } from 'pinia'
import type { UploadTask } from 'firebase/storage'
import { ref } from 'vue'
import {
  ATTACHMENT_QUOTA_BYTES,
  ATTACHMENTS_PER_FIELD_MAX,
  attachmentPath,
  attachmentThumbPath,
  fitsQuota,
  type Attachment,
} from '@lifeos/contracts'
import { OFFLINE_MESSAGE } from '@/core/offline/errors'
import { isOnline } from '@/core/offline/network'
import { newRecordId } from '@/core/work/work.repo'
import { attachmentName, checkAttachmentFile, type AttachmentKind } from './attachment-files'
import { makeThumbnail, stripImageMetadata } from './attachment-image'
import { imageHash } from './image-hash'
import { removeAttachment, startUpload } from './attachments.repo'
import { fetchAttachmentUsage } from './attachments.api'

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
  /** Nulo enquanto o arquivo é preparado: leitura, metadados, cota e miniatura. */
  progress: number | null
  message: string | null
  /** Arquivo escolhido, para reconhecer a mesma escolha repetida. */
  source: File
  // Dados para tentar de novo.
  workspaceId: string
  attachmentId: string
  path: string
  blob: Blob
  contentType: string
  // Miniatura de imagens. Sem ela, a galeria mostra a imagem inteira.
  thumb: { path: string; blob: Blob } | null
  imageHash: string | undefined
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
      async () => {
        // A miniatura vai depois da imagem e é pequena, então não tem cancelar próprio. Se falhar,
        // o anexo vale sem ela.
        const thumbPath = entry.thumb ? await uploadThumb(entry.thumb) : undefined
        const attachment: Attachment = {
          id: entry.attachmentId,
          name: entry.name,
          contentType: entry.contentType,
          size: entry.blob.size,
          path: entry.path,
          ...(thumbPath ? { thumbPath } : {}),
          ...(entry.imageHash ? { imageHash: entry.imageHash } : {}),
          uploadedAt: new Date().toISOString(),
        }
        // Se o formulário foi descartado durante o envio, o arquivo não tem para onde ir.
        const wanted = uploads.value.some((item) => item.id === entry.id)
        uploads.value = uploads.value.filter((item) => item.id !== entry.id)
        if (wanted) entry.onDone(attachment)
        else void discardFile(attachment)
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
   * começou ou foi descartado antes. A linha aparece já na escolha, porque a preparação pode demorar.
   */
  async function add(input: {
    workspaceId: string
    fieldKey: string
    kind: AttachmentKind
    file: File
    count: number
    /** Guarda a impressão da imagem. As regras da capa de tarefa não aceitam esse campo. */
    withHash?: boolean
    onDone: (attachment: Attachment) => void
  }): Promise<string | null> {
    if (!isOnline.value) return OFFLINE_MESSAGE
    if (input.count >= ATTACHMENTS_PER_FIELD_MAX) {
      return `Use até ${ATTACHMENTS_PER_FIELD_MAX} arquivos neste campo.`
    }
    const { file, workspaceId, fieldKey } = input
    // A mesma escolha repetida enquanto a primeira ainda está em curso: a linha dela já está na tela.
    // Sem comparar a data: no celular ela pode mudar a cada escolha da mesma foto.
    const repeated = uploads.value.some(
      ({ status, source, ...entry }) =>
        entry.fieldKey === fieldKey &&
        status === 'uploading' &&
        source.name === file.name &&
        source.size === file.size,
    )
    if (repeated) return null

    const id = newRecordId()
    const attachmentId = newRecordId()
    const name = attachmentName(file.name)
    uploads.value = [
      ...uploads.value,
      {
        id,
        fieldKey,
        name,
        status: 'uploading',
        progress: null,
        message: null,
        source: file,
        workspaceId,
        attachmentId,
        path: attachmentPath(workspaceId, attachmentId, name),
        blob: file,
        contentType: file.type,
        thumb: null,
        imageHash: undefined,
        onDone: input.onDone,
        task: null,
      },
    ]
    const prepared = await prepare(input, attachmentId).catch(
      () => 'Não foi possível ler este arquivo. Tente de novo.',
    )
    const entry = uploads.value.find((item) => item.id === id)
    // Cancelado ou trocado por outro durante a preparação.
    if (!entry) return null
    if (typeof prepared === 'string') {
      dismiss(id)
      return prepared
    }
    Object.assign(entry, prepared)
    run(entry)
    return null
  }

  /**
   * Confere o arquivo e monta o que vai ser enviado, ou retorna a mensagem de erro. Imagens são
   * regravadas, para tirar os metadados.
   */
  async function prepare(
    input: { workspaceId: string; kind: AttachmentKind; file: File; withHash?: boolean },
    attachmentId: string,
  ): Promise<string | Pick<UploadEntry, 'blob' | 'contentType' | 'thumb' | 'imageHash'>> {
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

    // A cota é conferida antes do envio. Sem resposta do servidor, não há como saber: não envia.
    const usage = await fetchAttachmentUsage(input.workspaceId).catch(() => null)
    if (!usage) return 'Não foi possível conferir o espaço disponível agora. Tente de novo.'
    if (!fitsQuota(usage.usedBytes, blob.size)) {
      return `Este espaço chegou ao limite de ${ATTACHMENT_QUOTA_BYTES / 1024 ** 3} GB de anexos. Remova arquivos ou limpe os anexos sem item.`
    }

    // Sem miniatura (falha ao gerar), o anexo continua valendo com a imagem inteira.
    const thumb = check.contentType.startsWith('image/')
      ? await makeThumbnail(blob).then(
          (thumbBlob) => ({
            path: attachmentThumbPath(input.workspaceId, attachmentId),
            blob: thumbBlob,
          }),
          () => null,
        )
      : null
    return {
      blob,
      contentType: blob.type || check.contentType,
      thumb,
      // Sem impressão, só o aviso de foto repetida deixa de funcionar.
      imageHash:
        input.withHash && check.contentType.startsWith('image/')
          ? await imageHash(blob).catch(() => undefined)
          : undefined,
    }
  }

  function retry(id: string): void {
    const entry = uploads.value.find((item) => item.id === id)
    if (entry && entry.status !== 'uploading') run(entry)
  }

  function cancel(id: string): void {
    const entry = uploads.value.find((item) => item.id === id)
    if (!entry) return
    // Na preparação não há o que tentar de novo: a imagem ainda está com os metadados.
    if (entry.progress === null) dismiss(id)
    else if (entry.task) entry.task.cancel()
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

  /** Remove o arquivo e a miniatura do Storage, ignorando erro de rede (o item fica sem o anexo de qualquer jeito). */
  async function discardFile(file: Pick<Attachment, 'path' | 'thumbPath'>): Promise<void> {
    const paths = [file.path, file.thumbPath].filter((path): path is string => Boolean(path))
    await Promise.all(
      paths.map((path) =>
        removeAttachment(path).catch(() => {
          // Órfão: fica no Storage até uma limpeza futura (ADR-063).
        }),
      ),
    )
  }

  /** Envia a miniatura. Falha vira nulo: o anexo segue sem ela. */
  async function uploadThumb(thumb: { path: string; blob: Blob }): Promise<string | undefined> {
    try {
      await startUpload(thumb.path, thumb.blob, 'image/jpeg', () => undefined).done
      return thumb.path
    } catch {
      return undefined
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
