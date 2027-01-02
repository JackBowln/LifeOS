import { acceptedContentTypes, ATTACHMENT_MAX_BYTES } from '@lifeos/contracts'

/**
 * Conferência de arquivos antes do envio (ADR-063). Puro: sem rede e sem DOM, para ser testado
 * direto. O tipo real vem dos primeiros bytes; o declarado pelo navegador só vale para texto.
 */

export type AttachmentKind = 'image' | 'file' | 'receipt'

/** Tipo pelos primeiros bytes, para os formatos binários aceitos. Nulo quando não reconhece. */
export function sniffBinaryType(bytes: Uint8Array): string | null {
  const starts = (signature: number[], offset = 0) =>
    signature.every((byte, index) => bytes[offset + index] === byte)
  if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp'
  if (starts([0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf'
  return null
}

const TEXT_TYPE_BY_EXTENSION: Record<string, string> = {
  csv: 'text/csv',
  txt: 'text/plain',
  md: 'text/markdown',
  markdown: 'text/markdown',
  json: 'application/json',
}

/** Texto aceito: UTF-8 válido, sem byte nulo. O tipo vem da extensão, não do navegador. */
function textType(name: string, bytes: Uint8Array): string | null {
  if (bytes.includes(0)) return null
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
  const extension = name.split('.').pop()?.toLowerCase() ?? ''
  return TEXT_TYPE_BY_EXTENSION[extension] ?? null
}

export type FileCheck = { ok: true; contentType: string } | { ok: false; message: string }

/** Confere tamanho, tipo real e se o campo aceita o formato. A mensagem é para a pessoa. */
export function checkAttachmentFile(
  kind: AttachmentKind,
  file: { name: string; size: number },
  bytes: Uint8Array,
): FileCheck {
  if (file.size === 0 || bytes.length === 0) return { ok: false, message: 'O arquivo está vazio.' }
  if (file.size > ATTACHMENT_MAX_BYTES) {
    return { ok: false, message: 'Use arquivos de até 10 MB.' }
  }
  const accepted = acceptedContentTypes(kind)
  const binary = sniffBinaryType(bytes)
  const contentType = binary ?? textType(file.name, bytes)
  if (!contentType || !accepted.includes(contentType)) {
    return {
      ok: false,
      message: {
        image: 'Este arquivo não é uma imagem JPEG, PNG ou WebP.',
        file: 'Este formato de arquivo não é aceito neste campo.',
        receipt: 'Use uma foto (JPEG, PNG ou WebP) ou um PDF.',
      }[kind],
    }
  }
  return { ok: true, contentType }
}

/** Nome guardado no anexo: aparado e limitado ao tamanho do contrato. */
export function attachmentName(name: string): string {
  return name.trim().slice(0, 120) || 'arquivo'
}
