import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

/**
 * Cifra de credenciais que não podem ser trocadas por um token (ADR-143). AES-256-GCM com a chave no
 * Secret Manager: quem ler o banco ou um backup dele não lê a senha. O `context` amarra o texto cifrado
 * à conta e à conexão: copiado para outro lugar, ele não abre.
 */
const VERSION = 'v1'

/** Nula quando a chave não é base64 de 32 bytes. */
function keyFrom(encoded: string): Buffer | null {
  const key = Buffer.from(encoded.trim(), 'base64')
  return key.length === 32 ? key : null
}

export function isCredentialKey(encoded: string): boolean {
  return keyFrom(encoded) !== null
}

export function sealCredential(text: string, encodedKey: string, context: string): string {
  const key = keyFrom(encodedKey)
  if (!key) throw new Error('credential key invalid')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(context))
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
  return [VERSION, ...[iv, cipher.getAuthTag(), data].map((part) => part.toString('base64'))].join(
    '.',
  )
}

/** Nulo quando o texto foi alterado, é de outra conta ou foi cifrado com outra chave. */
export function openCredential(sealed: string, encodedKey: string, context: string): string | null {
  const key = keyFrom(encodedKey)
  const [version, iv, tag, data] = sealed.split('.')
  if (!key || version !== VERSION || !iv || !tag || !data) return null
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'), {
      authTagLength: 16,
    })
      .setAAD(Buffer.from(context))
      .setAuthTag(Buffer.from(tag, 'base64'))
    return decipher.update(data, 'base64', 'utf8') + decipher.final('utf8')
  } catch {
    return null
  }
}
