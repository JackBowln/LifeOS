import {
  deleteObject,
  getBytes,
  ref,
  uploadBytesResumable,
  type UploadTask,
} from 'firebase/storage'
import { getFirebaseStorage } from '@/core/firebase/storage'
import type { Attachment } from '@lifeos/contracts'

/**
 * Armazenamento dos anexos (ADR-063). Os caminhos já vêm validados pelo contrato (`attachmentPath`).
 * Nenhum link público é gerado: a leitura é feita pelo SDK, com a sessão da pessoa.
 */

export function startUpload(
  path: string,
  blob: Blob,
  contentType: string,
  onProgress: (percent: number) => void,
): { task: UploadTask; done: Promise<void> } {
  const storage = getFirebaseStorage()
  const task = uploadBytesResumable(ref(storage, path), blob, { contentType })
  const done = new Promise<void>((resolve, reject) => {
    task.on(
      'state_changed',
      (snapshot) =>
        onProgress(
          snapshot.totalBytes > 0 ? (snapshot.bytesTransferred / snapshot.totalBytes) * 100 : 0,
        ),
      reject,
      () => resolve(),
    )
  })
  return { task, done }
}

/** Bytes de um anexo, para ver ou baixar. Cada chamada lê do Storage de novo. */
export async function readAttachment(path: string, contentType: string): Promise<Blob> {
  const storage = getFirebaseStorage()
  const bytes = await getBytes(ref(storage, path))
  return new Blob([bytes], { type: contentType })
}

/** Remove o arquivo. Arquivo que já não existe conta como removido. */
export async function removeAttachment(path: string): Promise<void> {
  const storage = getFirebaseStorage()
  try {
    await deleteObject(ref(storage, path))
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'storage/object-not-found')
      return
    throw error
  }
}

/**
 * Ver abre numa aba nova; baixar salva o arquivo. Os bytes são lidos com a sessão da pessoa, então
 * quem é leitor também consegue (regra de leitura do espaço).
 */
export async function openAttachment(
  attachment: Attachment,
  mode: 'view' | 'download',
): Promise<void> {
  const blob = await readAttachment(attachment.path, attachment.contentType)
  const url = URL.createObjectURL(blob)
  if (mode === 'view') {
    window.open(url, '_blank', 'noopener,noreferrer')
  } else {
    const link = document.createElement('a')
    link.href = url
    link.download = attachment.name
    link.click()
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
