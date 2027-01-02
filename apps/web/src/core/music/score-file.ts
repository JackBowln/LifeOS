/** Partitura guardada (ADR-170): gzip em base64, para caber num documento do Firestore. */

/** Formatos dos critérios: MusicXML e Guitar Pro. */
export const SCORE_ACCEPT = '.musicxml,.xml,.mxl,.gp,.gp3,.gp4,.gp5,.gpx,.gp7,.gp8'
export const SCORE_FILE_MAX = 10 * 1024 * 1024

export function isScoreName(name: string): boolean {
  return SCORE_ACCEPT.split(',').some((extension) => name.toLowerCase().endsWith(extension))
}

export async function packScore(bytes: Uint8Array): Promise<string> {
  const { gzipSync } = await import('fflate')
  let binary = ''
  for (const byte of gzipSync(bytes)) binary += String.fromCharCode(byte)
  return btoa(binary)
}

export async function unpackScore(data: string): Promise<Uint8Array> {
  const { gunzipSync } = await import('fflate')
  return gunzipSync(Uint8Array.from(atob(data), (char) => char.charCodeAt(0)))
}
