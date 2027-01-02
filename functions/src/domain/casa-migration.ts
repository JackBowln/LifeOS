import {
  CASA_BPS_TOTAL,
  CASA_PART_SCALE,
  CASA_WEEKDAYS,
  CasaAgreementSchema,
  CasaGroupSchema,
  CasaMenuSchema,
  CasaPersonSchema,
  CasaProductSchema,
  CasaPurchaseSchema,
  CasaSettlementSchema,
  CasaShoppingItemSchema,
  SCHEMA_VERSION,
  computeBalances,
  purchaseShares,
  purchaseTotalCents,
  type CasaLocation,
  type CasaPurchase,
  type CasaSettlement,
  type CasaSimpleSplit,
  type CasaUnit,
} from '@lifeos/contracts'

/**
 * Converte o backup da Casa 6 (house-management-app) para os registros da Casa (LIFE-64, ADR-164).
 * Só transforma dados: quem lê o arquivo e grava no emulador é tools/migrar-casa.mjs.
 */

type Row = Record<string, unknown> & { id: string }
type Cents = Record<string, number>

interface OldGroup {
  type: string
  ref?: string | number
  participants?: string[]
}
interface OldItem {
  name: string
  unitPriceCents: number
  qty: number
  discountCents?: number
  group: OldGroup
  method: string
  details?: Cents & { fixed?: Cents; proportional?: Cents }
}
interface OldPurchase {
  id: string
  date: string
  market?: string
  items: OldItem[]
  generalDiscountCents?: number
  deliveryFeeCents?: number
  bagFeeCents?: number
  paidBy?: { personId: string; amountCents: number }[]
  createdAt?: unknown
}
interface OldSettlement {
  id: string
  fromPersonId: string
  toPersonId: string
  amountCents: number
  date: string
  createdAt?: unknown
}
interface OldHousehold {
  name?: string
  currency: string
  people: { id: string; name: string; floor?: number | null; active?: boolean }[]
  couples: { id: string; name: string; members: string[] }[]
  customGroups: { id: string; name: string; members: string[] }[]
}
interface OldMenu {
  id: string
  weekStart: string
  days?: { label: string; dish: string; note?: string }[]
  prepTasks?: string[]
  importedAt?: unknown
}

export interface OldBackup {
  exportedAt: string
  household: OldHousehold
  products: Row[]
  shoppingList: Row[]
  purchases: OldPurchase[]
  settlements: OldSettlement[]
  menus: OldMenu[]
  menuHistory: { weekStart: string; dishes: string[] }[]
  agreements: Row[]
  inventory: Row[]
}

export interface MigrationDoc {
  /** Coleção dentro do espaço e id do documento. */
  collection: string
  id: string
  data: Record<string, unknown>
}
export interface MigrationNote {
  collection: string
  id: string
  message: string
}
export interface MigrationPlan {
  docs: MigrationDoc[]
  /** Impedem a migração: o registro não entra, e alguém precisa decidir. */
  blocked: MigrationNote[]
  /** Entram, mas com uma diferença que a pessoa precisa conhecer. */
  notes: MigrationNote[]
}

// ---------- Leitura do arquivo ----------

/** Valor do Firestore em JSON (`{ stringValue: … }`) para valor comum. */
function plain(value: Record<string, unknown>): unknown {
  const [kind, raw] = Object.entries(value)[0] ?? []
  if (kind === 'mapValue') return fields((raw as { fields?: Record<string, never> }).fields)
  if (kind === 'arrayValue') return ((raw as { values?: never[] }).values ?? []).map(plain)
  if (kind === 'integerValue' || kind === 'doubleValue') return Number(raw)
  return kind === 'nullValue' ? null : raw
}
const fields = (all: Record<string, Record<string, unknown>> = {}): Record<string, unknown> =>
  Object.fromEntries(Object.entries(all).map(([key, value]) => [key, plain(value)]))

/** Aceita a exportação da tela da Casa 6 e a cópia feita direto do Firestore. */
export function readOldBackup(file: unknown): OldBackup {
  const source = file as Record<string, unknown>
  let data = source
  if (source?.collections) {
    const collections = source.collections as Record<string, Record<string, { fields?: never }>>
    const rows = (name: string) =>
      Object.entries(collections[name] ?? {}).map(([id, doc]) => ({ ...fields(doc.fields), id }))
    const config = Object.fromEntries(rows('config').map((row) => [row.id, row]))
    data = {
      exportedAt: source.exportedAt,
      household: config.household,
      menuHistory: (config.menuHistory as { weeks?: unknown } | undefined)?.weeks,
      menus: rows('menu'),
      ...Object.fromEntries(
        ['products', 'shoppingList', 'purchases', 'settlements', 'agreements', 'inventory'].map(
          (name) => [name, rows(name)],
        ),
      ),
    }
  }
  const household = data?.household as Partial<OldHousehold> | undefined
  if (
    !household?.people?.length ||
    !household.currency ||
    Number.isNaN(Date.parse(String(data.exportedAt)))
  )
    throw new Error(
      'O arquivo não parece um backup da Casa 6: faltam a data, as pessoas ou a moeda.',
    )
  const list = (name: string) => (data[name] ?? []) as never[]
  return {
    exportedAt: new Date(String(data.exportedAt)).toISOString(),
    household: {
      ...household,
      currency: household.currency,
      people: household.people,
      couples: household.couples ?? [],
      customGroups: household.customGroups ?? [],
    },
    products: list('products'),
    shoppingList: list('shoppingList'),
    purchases: list('purchases'),
    settlements: list('settlements'),
    menus: list('menus'),
    menuHistory: list('menuHistory'),
    agreements: list('agreements'),
    inventory: list('inventory'),
  }
}

// ---------- A conta da Casa 6, para comparar ----------

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

/** Igual à origem: o que sobra em centavos vai para quem tem a maior fração. */
function oldProportional(total: number, ids: string[], weights: Cents): Cents {
  const all = sum(ids.map((id) => weights[id] || 0))
  if (all <= 0) return oldEqual(total, ids)
  const raw = ids.map((id) => (total * (weights[id] || 0)) / all)
  const floors = raw.map(Math.floor)
  const order = ids.map((_, i) => i).sort((a, b) => raw[b]! - floors[b]! - (raw[a]! - floors[a]!))
  const out = [...floors]
  for (let k = 0; k < total - sum(floors); k++) out[order[k % order.length]!]! += 1
  return Object.fromEntries(ids.map((id, i) => [id, out[i]!]))
}
const oldEqual = (total: number, ids: string[]) =>
  oldProportional(total, ids, Object.fromEntries(ids.map((id) => [id, 1])))

function participantsOf(
  group: OldGroup,
  { people, couples, customGroups }: OldHousehold,
): string[] {
  const active = people.filter((person) => person.active !== false)
  const byRef = (groups: { id: string; members: string[] }[]) =>
    groups.find(({ id }) => id === group.ref)?.members
  if (group.type === 'house') return active.map(({ id }) => id)
  if (group.type === 'floor')
    return active.filter(({ floor }) => floor === group.ref).map(({ id }) => id)
  if (group.type === 'couple') return byRef(couples) ?? []
  if (group.type === 'custom') return byRef(customGroups) ?? group.participants ?? []
  return group.type === 'person' ? [String(group.ref)] : []
}

function oldItemShares(item: OldItem, total: number, ids: string[]): Cents {
  const details = item.details ?? {}
  const pick = (values: Cents = {}) => Object.fromEntries(ids.map((id) => [id, values[id] || 0]))
  if (!ids.length) throw new Error('item sem participantes')
  if (item.method === 'equal') return oldEqual(total, ids)
  if (item.method === 'percentage') {
    if (Math.abs(sum(Object.values(pick(details))) - 100) > 0.01)
      throw new Error('percentuais não somam 100%')
    return oldProportional(total, ids, pick(details))
  }
  if (item.method === 'quantity' || item.method === 'weight')
    return oldProportional(total, ids, pick(details))
  if (item.method === 'fixed') {
    if (sum(Object.values(pick(details))) !== total)
      throw new Error('valores fixos não somam o item')
    return pick(details)
  }
  if (item.method === 'combo') {
    const fixed = pick(details.fixed)
    const weights = pick(details.proportional)
    const rest = total - sum(Object.values(fixed))
    const sharing = ids.filter((id) => weights[id]! > 0)
    if (rest < 0 || (rest > 0 && !sharing.length))
      throw new Error('fixo e proporcional não fecham o item')
    const shared = rest > 0 ? oldProportional(rest, sharing, weights) : {}
    return Object.fromEntries(ids.map((id) => [id, fixed[id]! + (shared[id] ?? 0)]))
  }
  throw new Error('método de divisão desconhecido')
}

/** Total e parte de cada pessoa como a Casa 6 mostra. Lança erro onde ela também não consegue contar. */
export function oldPurchase(
  purchase: OldPurchase,
  household: OldHousehold,
): { totalCents: number; shares: Cents } {
  let totals = purchase.items.map(
    (item) => Math.round(item.unitPriceCents * item.qty) - (item.discountCents || 0),
  )
  const extra =
    (purchase.deliveryFeeCents || 0) +
    (purchase.bagFeeCents || 0) -
    (purchase.generalDiscountCents || 0)
  if (extra !== 0 && sum(totals) > 0) {
    const ids = totals.map((_, i) => String(i))
    const weights = Object.fromEntries(totals.map((cents, i) => [String(i), Math.max(cents, 0)]))
    const spread = oldProportional(extra, ids, weights)
    totals = totals.map((cents, i) => cents + spread[String(i)]!)
  }
  const shares: Cents = {}
  purchase.items.forEach((item, i) => {
    const ids = participantsOf(item.group, household)
    for (const [id, cents] of Object.entries(oldItemShares(item, totals[i]!, ids)))
      shares[id] = (shares[id] ?? 0) + cents
  })
  return { totalCents: sum(totals), shares }
}

// ---------- Conversão ----------

const UNITS: Record<string, [CasaUnit, number]> = {
  '': ['un', 1],
  un: ['un', 1],
  unid: ['un', 1],
  unidade: ['un', 1],
  unidades: ['un', 1],
  kg: ['kg', 1],
  g: ['g', 1],
  l: ['l', 1],
  litro: ['l', 1],
  litros: ['l', 1],
  ml: ['ml', 1],
  cl: ['ml', 10],
}
const LOCATIONS: Record<string, CasaLocation> = {
  despensa: 'pantry',
  frigorifico: 'fridge',
  congelador: 'freezer',
  limpeza: 'cleaning',
}

/** "2 kg" vira quantidade e unidade. Nulo quando o texto diz outra coisa. */
function quantityOf(text: unknown): { qty: number; unit: CasaUnit } | null {
  const match = /^(\d+(?:[.,]\d{1,3})?)\s*([a-z]*)\.?$/i.exec(String(text ?? '').trim())
  const unit = UNITS[match?.[2]?.toLowerCase() ?? '-']
  return match && unit
    ? { qty: Number(match[1]!.replace(',', '.')) * unit[1], unit: unit[0] }
    : null
}

function splitOf(item: OldItem, ids: string[]): CasaSimpleSplit {
  const details = item.details ?? {}
  const scaled = (values: Cents = {}, scale = 1) =>
    Object.fromEntries(ids.map((id) => [id, Math.round((values[id] || 0) * scale)]))
  switch (item.method) {
    case 'percentage':
      return { method: 'percentage', bps: scaled(details, CASA_BPS_TOTAL / 100) }
    case 'fixed':
      return { method: 'fixed', cents: scaled(details) }
    case 'quantity':
    case 'weight': {
      const parts = scaled(details, CASA_PART_SCALE)
      return sum(Object.values(parts)) ? { method: item.method, parts } : { method: 'equal' }
    }
    case 'combo':
      return {
        method: 'combo',
        cents: scaled(details.fixed),
        parts: scaled(details.proportional, CASA_PART_SCALE),
      }
    default:
      return { method: 'equal' }
  }
}

const sameShares = (a: Cents, b: Cents) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].every((id) => (a[id] ?? 0) === (b[id] ?? 0))

/** As partes exatas da origem, quando as duas contas arredondam de formas diferentes. */
function exactShares(shares: Cents, total: number): CasaPurchase['split'] {
  const sign = total < 0 ? -1 : 1
  if (Object.values(shares).some((cents) => cents * sign < 0))
    throw new Error('a divisão mistura compra e devolução e não tem equivalente')
  return {
    method: 'fixed',
    cents: Object.fromEntries(Object.entries(shares).map(([id, cents]) => [id, cents * sign || 0])),
  }
}

export function planMigration(backup: OldBackup, workspaceId: string, uid: string): MigrationPlan {
  const { household, exportedAt } = backup
  const plan: MigrationPlan = { docs: [], blocked: [], notes: [] }
  const people = new Set(household.people.map(({ id }) => id))

  /** Datas ausentes viram a da exportação: repetir a importação precisa dar o mesmo registro. */
  const instant = (value: unknown) => {
    const date = new Date(value as string | number)
    return value && !Number.isNaN(date.getTime()) ? date.toISOString() : exportedAt
  }
  const created = (at?: unknown) => ({
    workspaceId,
    schemaVersion: SCHEMA_VERSION,
    createdBy: uid,
    createdAt: instant(at),
  })
  const record = (at?: unknown) => ({
    ...created(at),
    updatedBy: uid,
    updatedAt: exportedAt,
    version: 0,
  })
  const note = (collection: string, id: string, message: string) =>
    plan.notes.push({ collection, id, message })

  /** Um registro com problema não derruba os outros: ele entra na lista do que impede a migração. */
  function add(
    collection: string,
    id: string,
    schema: {
      safeParse(value: unknown): { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }
    },
    build: () => Record<string, unknown>,
  ): void {
    try {
      const data = { id, ...build() }
      const result = schema.safeParse(data)
      if (!result.success) {
        const where = result.error!.issues.map(({ path }) => path.join('.')).join(', ')
        throw new Error(`campo fora do formato: ${where}`)
      }
      plan.docs.push({ collection, id, data })
    } catch (error) {
      plan.blocked.push({ collection, id, message: (error as Error).message })
    }
  }
  const known = (ids: string[]) => {
    if (ids.some((id) => !people.has(id)))
      throw new Error('cita uma pessoa que não está no cadastro')
    return ids
  }

  for (const person of household.people)
    add('casaPeople', person.id, CasaPersonSchema, () => ({
      ...record(),
      name: person.name,
      active: person.active !== false,
    }))
  for (const [kind, groups] of [
    ['couple', household.couples],
    ['group', household.customGroups],
  ] as const)
    for (const group of groups)
      add('casaGroups', group.id, CasaGroupSchema, () => ({
        ...record(),
        name: group.name,
        kind,
        memberIds: known(group.members),
        active: true,
      }))

  for (const item of backup.shoppingList) {
    const gone = ['Cancelado', 'Indisponível'].includes(String(item.state))
    add('casaShopping', item.id, CasaShoppingItemSchema, () => ({
      ...record(item.createdAt),
      name: item.name,
      qty: item.qtyText ?? '',
      state: item.state === 'Comprado' ? 'bought' : gone ? 'removed' : 'to_buy',
    }))
  }

  const stocked = new Set<string>()
  const nameKey = (name: unknown) => String(name).trim().toLowerCase()
  for (const item of backup.inventory) {
    stocked.add(nameKey(item.name))
    const amount = quantityOf(item.qtyText)
    const min = quantityOf(item.minStock)
    if (!amount) note('casaProducts', item.id, 'quantidade em texto livre: entra como 0, conferir')
    add('casaProducts', item.id, CasaProductSchema, () => ({
      ...record(item.updatedAt),
      name: item.name,
      unit: amount?.unit ?? 'un',
      qty: amount?.qty ?? 0,
      minQty: min && min.unit === amount?.unit ? min.qty : null,
      location: LOCATIONS[String(item.location)] ?? 'other',
      active: true,
    }))
  }
  for (const product of backup.products) {
    // O LifeOS guarda produto e estoque juntos: o que já veio do inventário não se repete.
    if (stocked.has(nameKey(product.name))) {
      note('casaProducts', product.id, 'mesmo nome de um item do inventário: fica um só')
      continue
    }
    add('casaProducts', product.id, CasaProductSchema, () => ({
      ...record(product.createdAt),
      name: product.name,
      unit: UNITS[String(product.unit ?? '').toLowerCase()]?.[0] ?? 'un',
      qty: 0,
      minQty: null,
      location: 'other',
      active: true,
    }))
  }

  const weeks = new Set<string>()
  const menu = (week: string, days: { dish: string; note: string }[], old?: OldMenu) => {
    weeks.add(week)
    add('casaMenus', week, CasaMenuSchema, () => ({
      ...record(old?.importedAt),
      days,
      ingredients: backup.shoppingList
        .filter((item) => item.menuWeek === week)
        .map((item) => (item.qtyText ? `${item.name}: ${item.qtyText}` : String(item.name)))
        .join('\n'),
      prep: (old?.prepTasks ?? []).join('\n'),
    }))
  }
  for (const old of backup.menus) {
    const labels = (old.days ?? []).map(({ label }) => label)
    if (labels.some((label) => !(CASA_WEEKDAYS as readonly string[]).includes(label)))
      note('casaMenus', old.weekStart, 'um dia tem nome desconhecido e ficou de fora')
    const days = CASA_WEEKDAYS.map((label) => {
      const day = old.days?.find((entry) => entry.label === label)
      return { dish: day?.dish ?? '', note: day?.note ?? '' }
    })
    menu(old.weekStart, days, old)
  }
  for (const { weekStart, dishes } of backup.menuHistory)
    if (!weeks.has(weekStart))
      menu(
        weekStart,
        CASA_WEEKDAYS.map((_, i) => ({ dish: dishes[i] ?? '', note: '' })),
      )

  for (const agreement of backup.agreements) {
    note('casaAgreements', agreement.id, 'só quem importa consegue ler: incluir os participantes')
    add('casaAgreements', agreement.id, CasaAgreementSchema, () => ({
      ...record(agreement.createdAt),
      text: agreement.text,
      date: agreement.validFrom,
      participantUids: [uid],
      active: agreement.active !== false,
      history: ((agreement.history ?? []) as { text: string; validFrom: string }[]).map(
        ({ text, validFrom }) => ({ text, date: validFrom }),
      ),
    }))
  }

  for (const old of backup.purchases)
    add('casaPurchases', old.id, CasaPurchaseSchema, () => {
      const { totalCents, shares } = oldPurchase(old, household)
      const participantIds = known(Object.keys(shares))
      const items = old.items.map((item) => ({
        name: item.name,
        unitCents: item.unitPriceCents,
        qty: item.qty,
        discountCents: item.discountCents || 0,
      }))
      const extras = {
        discountCents: old.generalDiscountCents || 0,
        deliveryCents: old.deliveryFeeCents || 0,
        bagCents: old.bagFeeCents || 0,
      }
      const withExtras = Object.values(extras).some((cents) => cents !== 0) ? { extras } : {}
      if (purchaseTotalCents(items, withExtras.extras) !== totalCents)
        throw new Error('o total difere do calculado pelo LifeOS')

      const sign = totalCents < 0 ? -1 : 1
      const paid = (old.paidBy ?? []).map(({ personId, amountCents }) => ({
        personId,
        cents: amountCents * sign,
      }))
      known(paid.map(({ personId }) => personId))
      if (!paid.length || sum(paid.map(({ cents }) => cents)) !== Math.abs(totalCents))
        throw new Error('o que foi pago não fecha com o total')

      let split: CasaPurchase['split'] = {
        method: 'items',
        items: old.items.map((item) => {
          const ids = participantsOf(item.group, household)
          return { participantIds: ids, split: splitOf(item, ids) }
        }),
      }
      const base = { items, ...withExtras, participantIds }
      let same = false
      try {
        same = sameShares(purchaseShares({ ...base, split }), shares)
      } catch {
        // Uma divisão que o LifeOS não aceita também usa as partes exatas.
      }
      if (!same) {
        split = exactShares(shares, totalCents)
        note(
          'casaPurchases',
          old.id,
          'arredondamento diferente: entra com os valores exatos de cada um',
        )
      }
      return {
        ...created(old.createdAt),
        ...base,
        date: old.date,
        description: old.market?.trim() || 'Compra',
        currency: household.currency,
        totalCents,
        payerId: paid[0]!.personId,
        ...(paid.length > 1 ? { payers: paid } : {}),
        split,
        shares: purchaseShares({ ...base, split }),
      }
    })

  for (const old of backup.settlements)
    add('casaSettlements', old.id, CasaSettlementSchema, () => {
      const [fromId, toId] = known([old.fromPersonId, old.toPersonId])
      if (fromId === toId) throw new Error('quem paga e quem recebe são a mesma pessoa')
      return {
        ...created(old.createdAt),
        date: old.date,
        currency: household.currency,
        fromId,
        toId,
        cents: old.amountCents,
      }
    })

  return plan
}

// ---------- Relatório ----------

export interface MigrationCheck {
  /** "contagem", "gasto 2026-12" ou "saldo". */
  kind: string
  key: string
  before: number
  after: number
}

/** Confronta o que a Casa 6 mostra com o que ficou gravado no LifeOS. */
export function compareMigration(
  backup: OldBackup,
  stored: Record<string, Record<string, unknown>[]>,
): MigrationCheck[] {
  const { household } = backup
  const checks: MigrationCheck[] = []
  const counts: [string, number][] = [
    ['casaPeople', household.people.length],
    ['casaGroups', household.couples.length + household.customGroups.length],
    ['casaShopping', backup.shoppingList.length],
    ['casaAgreements', backup.agreements.length],
    ['casaPurchases', backup.purchases.length],
    ['casaSettlements', backup.settlements.length],
    [
      'casaMenus',
      new Set([...backup.menus, ...backup.menuHistory].map(({ weekStart }) => weekStart)).size,
    ],
    [
      'casaProducts',
      backup.inventory.length +
        backup.products.filter(
          ({ name }) =>
            !backup.inventory.some(
              (item) =>
                String(item.name).trim().toLowerCase() === String(name).trim().toLowerCase(),
            ),
        ).length,
    ],
  ]
  for (const [key, before] of counts)
    checks.push({ kind: 'contagem', key, before, after: stored[key]?.length ?? 0 })

  const purchases = (stored.casaPurchases ?? []) as unknown as CasaPurchase[]
  const settlements = (stored.casaSettlements ?? []) as unknown as CasaSettlement[]
  const before = new Map<string, number>()
  const after = new Map<string, number>()
  const bump = (map: Map<string, number>, kind: string, id: string, cents: number) =>
    map.set(`${kind}|${id}`, (map.get(`${kind}|${id}`) ?? 0) + cents)

  for (const { id } of household.people) bump(before, 'saldo', id, 0)
  for (const old of backup.purchases) {
    let result
    try {
      result = oldPurchase(old, household)
    } catch {
      // A Casa 6 ignora em silêncio a compra que não sabe dividir. Aqui ela já está entre os impedimentos.
      continue
    }
    for (const [id, cents] of Object.entries(result.shares)) {
      bump(before, `gasto ${old.date.slice(0, 7)}`, id, cents)
      bump(before, 'saldo', id, -cents)
    }
    for (const { personId, amountCents } of old.paidBy ?? [])
      bump(before, 'saldo', personId, amountCents)
  }
  for (const { fromPersonId, toPersonId, amountCents } of backup.settlements) {
    bump(before, 'saldo', fromPersonId, amountCents)
    bump(before, 'saldo', toPersonId, -amountCents)
  }

  for (const { date, shares } of purchases)
    for (const [id, cents] of Object.entries(shares))
      bump(after, `gasto ${date.slice(0, 7)}`, id, cents)
  const balances = computeBalances(purchases, settlements)[household.currency] ?? {}
  for (const [id, cents] of Object.entries(balances)) bump(after, 'saldo', id, cents)

  for (const entry of [...new Set([...before.keys(), ...after.keys()])].sort()) {
    const [kind, key] = entry.split('|') as [string, string]
    checks.push({ kind, key, before: before.get(entry) ?? 0, after: after.get(entry) ?? 0 })
  }
  return checks
}
