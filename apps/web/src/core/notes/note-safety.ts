import { attachmentPath, parseNoteImageUrl } from '@lifeos/contracts'

/** Endereços que uma nota pode ter, venham da digitação, de fora ou da nota gravada (ADR-107). */
export const isSafeLink = (url: string): boolean => /^(https?:\/\/|mailto:)[^\s]+$/i.test(url)

export const isSafeImage = (url: string): boolean =>
  /^https?:\/\/[^\s]+$/i.test(url) || parseNoteImageUrl(url) !== null

/** Arquivo de uma imagem enviada à nota, ou nulo quando o endereço não é de anexo. */
export function noteImageFile(
  url: string,
  workspaceId: string | null,
): { path: string; type: string } | null {
  const image = parseNoteImageUrl(url)
  if (!image || !workspaceId) return null
  const kind = /\.(png|webp)$/i.exec(image.name)?.[1]?.toLowerCase() ?? 'jpeg'
  return { path: attachmentPath(workspaceId, image.id, image.name), type: `image/${kind}` }
}
