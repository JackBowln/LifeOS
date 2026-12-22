import { CASA_MAX_ITEMS, type ReceiptDraft } from '@lifeos/contracts'
import { centsToAmountText } from '@/core/finance/finance.logic'

/** Linha editável do formulário de compra, em texto como o usuário digita. */
export interface DraftItemRow {
  name: string
  price: string
  qty: string
  discount: string
}

/**
 * Converte o rascunho do recibo em itens para revisão. Linhas sem texto ou com valor não
 * positivo ficam de fora (descontos e totais já aparecem nos avisos). O usuário confere tudo.
 */
export function receiptRowsFromDraft(draft: ReceiptDraft): DraftItemRow[] {
  return draft.lines
    .filter((line) => line.text.trim() !== '' && line.amountCents > 0)
    .slice(0, CASA_MAX_ITEMS)
    .map((line) => ({
      name: line.text.trim(),
      price: centsToAmountText(line.amountCents),
      qty: '1',
      discount: '',
    }))
}

/** Motivo para recusar a foto antes de enviar, ou null se ela pode seguir. */
export function receiptFileProblem(file: File): string | null {
  if (file.type !== 'image/jpeg' && file.type !== 'image/png') {
    return 'Envie uma foto em JPEG ou PNG.'
  }
  return null
}

/**
 * Lado maior da foto enviada, em pixels. Foto de celular costuma passar dos 4 MB aceitos: ela é
 * reduzida no aparelho, o que também tira a localização e os demais metadados.
 */
export const RECEIPT_MAX_SIDE = 3000

/** Lê o arquivo como base64 puro, sem o prefixo data: que o servidor não espera. */
export function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result ?? '')
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error ?? new Error('Não foi possível ler a foto.'))
    reader.readAsDataURL(file)
  })
}
