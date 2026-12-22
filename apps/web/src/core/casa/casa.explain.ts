import {
  CASA_PART_SCALE,
  purchaseLines,
  purchaseTotalCents,
  type CasaPurchase,
  type CasaPurchaseLine,
} from '@lifeos/contracts'

export interface ShareExplanation {
  personId: string
  cents: number
  /** Uma conta por linha; na divisão por item, uma por item da pessoa. */
  steps: string[]
}

type Money = (cents: number) => string

function describe(
  { item, totalCents, extraCents, split, parts }: CasaPurchaseLine,
  personId: string,
  money: Money,
  locale: string,
): string | null {
  const own = parts[personId]
  if (!own) return null
  const number = (value: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(value)
  const part = number(own.part / CASA_PART_SCALE)
  const partTotal = number(own.partTotal / CASA_PART_SCALE)

  const terms: string[] = []
  if (split.method === 'fixed' || own.fixedCents !== 0) {
    terms.push(`${money(own.fixedCents)} de valor fixo`)
  }
  if (split.method === 'equal') terms.push(`${money(totalCents)} ÷ ${own.partTotal}`)
  if (split.method === 'percentage')
    terms.push(`${number(own.part / 100)}% de ${money(totalCents)}`)
  if (split.method === 'quantity')
    terms.push(`${part} de ${partTotal} unidades de ${money(totalCents)}`)
  if (split.method === 'weight') terms.push(`peso ${part} de ${partTotal} em ${money(totalCents)}`)
  if (split.method === 'combo' && own.part > 0) {
    terms.push(`${part} de ${partTotal} partes do resto (${money(own.poolCents)})`)
  }
  if (terms.length === 0) terms.push('sem valor fixo e sem partes')
  if (own.roundingCents !== 0) terms.push('1 centavo do arredondamento')
  const sum = terms.join(' + ')
  if (!item) return sum
  const extras = extraCents ? ` (com ${money(extraCents)} de taxas e desconto)` : ''
  return `${item.name}${extras}: ${sum} = ${money(own.cents)}`
}

/** De onde sai o total, quando há taxas ou desconto; nulo quando é só a soma dos itens. */
export function explainTotal(
  { items, extras }: Pick<CasaPurchase, 'items' | 'extras'>,
  money: Money,
): string | null {
  if (!extras) return null
  const terms = [`Itens ${money(purchaseTotalCents(items))}`]
  if (extras.deliveryCents) terms.push(`+ entrega ${money(extras.deliveryCents)}`)
  if (extras.bagCents) terms.push(`+ sacolas ${money(extras.bagCents)}`)
  if (extras.discountCents) terms.push(`− desconto ${money(extras.discountCents)}`)
  return `${terms.join(' ')} = ${money(purchaseTotalCents(items, extras))}`
}

/** De onde sai o valor de cada pessoa, com a mesma conta que o servidor grava. */
export function explainPurchase(
  purchase: Pick<CasaPurchase, 'items' | 'extras' | 'participantIds' | 'split'>,
  money: Money,
  locale: string,
): ShareExplanation[] {
  const lines = purchaseLines(purchase)
  return purchase.participantIds.map((personId) => {
    const steps = lines
      .map((line) => describe(line, personId, money, locale))
      .filter((step) => step !== null)
    return {
      personId,
      cents: lines.reduce((sum, line) => sum + (line.parts[personId]?.cents ?? 0), 0),
      steps: steps.length ? steps : ['não divide nenhum item'],
    }
  })
}
