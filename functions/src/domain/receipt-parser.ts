import type { ReceiptDraft, ReceiptLine } from '@lifeos/contracts'

/** Valor no fim da linha, no formato brasileiro/português (1.234,56) ou com ponto (12.34). */
const AMOUNT_AT_END = /(-?)(\d{1,3}(?:\.\d{3})+|\d+)[,.](\d{2})\s*(?:€|EUR)?\s*$/

/** Linhas que não são itens: totais, impostos, troco e formas de pagamento. */
const NOT_ITEM =
  /subtotal|total|troco|\biva\b|imposto|cart[ãa]o|multibanco|dinheiro|pagamento|\bnif\b/i

/** Desconto, devolução ou taxa: o valor negativo não vira item, mas avisa a revisão. */
const ADJUSTMENT = /desconto|devolu[çc][ãa]o|cupom|promo/i

function toCents(sign: string, whole: string, cents: string): number {
  const value = Number(whole.replace(/\./g, '')) * 100 + Number(cents)
  return sign === '-' ? -value : value
}

/**
 * Lê o texto de um recibo e separa itens, total e avisos. Heurística pura, sem IA: o resultado
 * é um rascunho para o usuário revisar, nunca um dado confirmado.
 */
export function parseReceiptText(rawText: string): ReceiptDraft {
  const lines: ReceiptLine[] = []
  const warnings: string[] = []
  let totalCents: number | null = null
  let totalIsPayable = false

  for (const raw of rawText.split(/\r?\n/)) {
    const line = raw.trim()
    const match = AMOUNT_AT_END.exec(line)
    if (!match) continue
    const [whole, sign = '', intPart = '0', cents = '00'] = match
    const amount = toCents(sign, intPart, cents)
    const label = line
      .slice(0, line.length - whole.length)
      .replace(/[\s.:-]+$/, '')
      .trim()

    if (/total/i.test(label) && !/subtotal/i.test(label)) {
      // "TOTAL A PAGAR" vale mais que um "TOTAL" comum; o último total vence entre iguais.
      const payable = /a pagar/i.test(label)
      if (payable || !totalIsPayable) {
        totalCents = amount
        totalIsPayable = payable
      }
      continue
    }
    if (ADJUSTMENT.test(label) || amount < 0) {
      warnings.push(`Desconto ou devolução para revisar: "${label || line}"`)
      continue
    }
    if (NOT_ITEM.test(label) || label === '') continue
    lines.push({ text: label.slice(0, 200), amountCents: amount })
  }

  if (lines.length === 0) warnings.push('Nenhum item reconhecido. Revise a foto ou cadastre à mão.')
  if (totalCents === null) {
    warnings.push('Total não encontrado. Confira o valor antes de salvar.')
  } else {
    const sum = lines.reduce((acc, line) => acc + line.amountCents, 0)
    if (sum !== totalCents) {
      warnings.push(
        `A soma dos itens difere do total em ${Math.abs(sum - totalCents)} centavo(s). Confira.`,
      )
    }
  }

  return { rawText, lines, totalCents, warnings }
}
