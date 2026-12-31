import { gunzipSync } from 'node:zlib'
import { getStorage } from 'firebase-admin/storage'

/** Lê um arquivo do índice de acordes. Nulo quando ele não existe; outra falha é erro. */
export async function readChordsFile(path: string): Promise<Record<string, string> | null> {
  const file = getStorage().bucket().file(path)
  const [exists] = await file.exists()
  if (!exists) return null
  // Sem descompactar no caminho: o arquivo chega igual, com ou sem Content-Encoding.
  const [content] = await file.download({ decompress: false })
  return JSON.parse(gunzipSync(content).toString('utf8')) as Record<string, string>
}
