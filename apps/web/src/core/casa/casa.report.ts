import type {
  CasaBudget,
  CasaCategory,
  CasaGroup,
  CasaPurchase,
  UserPreferences,
} from '@lifeos/contracts'

export const CATEGORY_LABEL: Record<CasaCategory, string> = {
  groceries: 'Mercado',
  cleaning: 'Limpeza e higiene',
  bills: 'Contas da casa',
  rent: 'Aluguel e condomínio',
  home: 'Móveis e manutenção',
  meals: 'Refeições fora',
  transport: 'Transporte',
  health: 'Saúde',
  leisure: 'Lazer',
  other: 'Outros',
}

export const categoryLabel = (category: CasaCategory | undefined): string =>
  category ? CATEGORY_LABEL[category] : 'Sem categoria'

/** Mês (AAAA-MM), ano (AAAA) ou vazio para tudo: é o começo da data da compra. */
export type ReportPeriod = string

export function periodLabel(period: ReportPeriod, locale: UserPreferences['locale']): string {
  if (!period) return 'Todo o período'
  if (period.length === 4) return `Ano de ${period}`
  return new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${period}-01T00:00:00Z`))
}

/** O mês atual e todos os meses e anos com compra, do mais novo para o mais antigo. */
export function reportPeriods(
  purchases: readonly Pick<CasaPurchase, 'date'>[],
  thisMonth: string,
): ReportPeriod[] {
  const months = new Set([thisMonth, ...purchases.map(({ date }) => date.slice(0, 7))])
  const years = new Set([...months].map((month) => month.slice(0, 4)))
  return [...[...months].sort().reverse(), ...[...years].sort().reverse(), '']
}

export interface ReportRow<K> {
  key: K
  cents: number
}
export interface PersonRow {
  personId: string
  /** O que saiu do bolso. */
  paidCents: number
  /** O que coube à pessoa na divisão. */
  shareCents: number
}
export interface GroupRow {
  group: CasaGroup
  /** Compras divididas só por este casal ou grupo. */
  ownCents: number
  /** Soma do que coube aos membros de hoje em todas as compras. */
  shareCents: number
}
export interface CasaReport {
  count: number
  totalCents: number
  people: PersonRow[]
  groups: GroupRow[]
  categories: ReportRow<CasaCategory | undefined>[]
  months: ReportRow<string>[]
}

type Spent = Pick<
  CasaPurchase,
  'date' | 'currency' | 'totalCents' | 'payerId' | 'payers' | 'shares' | 'groupId' | 'category'
>

/** Gastos de um período numa moeda. Acertos não são despesa e não entram; devoluções diminuem. */
export function buildReport(
  purchases: readonly Spent[],
  groups: readonly CasaGroup[],
  period: ReportPeriod,
  currency: string,
): CasaReport {
  const list = purchases.filter(
    (purchase) => purchase.currency === currency && purchase.date.startsWith(period),
  )
  const paid = new Map<string, number>()
  const shares = new Map<string, number>()
  const byGroup = new Map<string, number>()
  const byCategory = new Map<CasaCategory | undefined, number>()
  const byMonth = new Map<string, number>()
  const add = <K>(map: Map<K, number>, key: K, cents: number) =>
    map.set(key, (map.get(key) ?? 0) + cents)

  let totalCents = 0
  for (const purchase of list) {
    totalCents += purchase.totalCents
    if (purchase.payers) {
      const sign = purchase.totalCents < 0 ? -1 : 1
      for (const { personId, cents } of purchase.payers) add(paid, personId, sign * cents)
    } else add(paid, purchase.payerId, purchase.totalCents)
    for (const [personId, cents] of Object.entries(purchase.shares)) add(shares, personId, cents)
    if (purchase.groupId) add(byGroup, purchase.groupId, purchase.totalCents)
    add(byCategory, purchase.category, purchase.totalCents)
    add(byMonth, purchase.date.slice(0, 7), purchase.totalCents)
  }

  return {
    count: list.length,
    totalCents,
    people: [...new Set([...paid.keys(), ...shares.keys()])].map((personId) => ({
      personId,
      paidCents: paid.get(personId) ?? 0,
      shareCents: shares.get(personId) ?? 0,
    })),
    groups: groups
      .filter((group) => group.active || byGroup.has(group.id))
      .map((group) => ({
        group,
        ownCents: byGroup.get(group.id) ?? 0,
        shareCents: group.memberIds.reduce((sum, id) => sum + (shares.get(id) ?? 0), 0),
      })),
    categories: [...byCategory]
      .map(([key, cents]) => ({ key, cents }))
      .sort((a, b) => b.cents - a.cents),
    months: monthsBetween([...byMonth.keys()].sort()).map((key) => ({
      key,
      cents: byMonth.get(key) ?? 0,
    })),
  }
}

/** Do primeiro ao último mês, sem pular os que não têm compra. */
function monthsBetween(sorted: string[]): string[] {
  const last = sorted.at(-1)
  const months: string[] = []
  let current = sorted[0]
  while (last && current && current <= last) {
    months.push(current)
    const [year = 0, month = 0] = current.split('-').map(Number)
    current = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7)
  }
  return months
}

/** A partir daqui a tela avisa que o orçamento está perto do limite. */
export const BUDGET_WARN_PERCENT = 80

export interface BudgetUsage {
  budget: CasaBudget
  spentCents: number
  percent: number
  state: 'ok' | 'near' | 'over'
}

/**
 * Quanto do orçamento de cada categoria foi usado no mês.
 * shortcut: o limite de hoje vale também para os meses passados; guardar um limite por mês se for
 * preciso comparar com o que valia na época.
 */
export function budgetUsage(
  purchases: readonly Spent[],
  budgets: readonly CasaBudget[],
  month: string,
): BudgetUsage[] {
  return budgets
    .filter((budget) => budget.active)
    .map((budget) => {
      const spentCents = purchases
        .filter(
          (purchase) =>
            purchase.currency === budget.currency &&
            purchase.category === budget.category &&
            purchase.date.startsWith(month),
        )
        .reduce((sum, purchase) => sum + purchase.totalCents, 0)
      return {
        budget,
        spentCents,
        percent: Math.floor((spentCents * 100) / budget.cents),
        state:
          spentCents > budget.cents
            ? ('over' as const)
            : spentCents * 100 >= budget.cents * BUDGET_WARN_PERCENT
              ? ('near' as const)
              : ('ok' as const),
      }
    })
    .sort((a, b) =>
      CATEGORY_LABEL[a.budget.category].localeCompare(CATEGORY_LABEL[b.budget.category], 'pt-BR'),
    )
}
