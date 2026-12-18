import {
  deleteObject,
  getBytes,
  ref,
  uploadBytesResumable,
  type UploadTask,
} from 'firebase/storage'
import { getFirebase } from '@/core/firebase/firebase'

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
  const { storage } = getFirebase()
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
  const { storage } = getFirebase()
  const bytes = await getBytes(ref(storage, path))
  return new Blob([bytes], { type: contentType })
}

/** Remove o arquivo. Arquivo que já não existe conta como removido. */
export async function removeAttachment(path: string): Promise<void> {
  const { storage } = getFirebase()
  try {
    await deleteObject(ref(storage, path))
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'storage/object-not-found')
      return
    throw error
  }
}
