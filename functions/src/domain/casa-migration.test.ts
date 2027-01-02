import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  compareMigration,
  planMigration,
  readOldBackup,
  type MigrationPlan,
} from './casa-migration'

const example = (): Record<string, never> =>
  JSON.parse(
    readFileSync(new URL('../../../tools/exemplos/casa6.json', import.meta.url), 'utf8'),
  ) as Record<string, never>
const storedBy = ({ docs }: MigrationPlan) => {
  const stored: Record<string, Record<string, unknown>[]> = {}
  for (const { collection, data } of docs) (stored[collection] ??= []).push(data)
  return stored
}

describe('migração da Casa 6', () => {
  const backup = readOldBackup(example())
  const plan = planMigration(backup, 'espaco', 'dono')
  const doc = (id: string) => plan.docs.find((entry) => entry.id === id)?.data as never

  it('converte tudo e os totais e saldos batem com a origem', () => {
    expect(plan.blocked).toEqual([])
    const checks = compareMigration(backup, storedBy(plan))
    expect(checks.filter(({ before, after }) => before !== after)).toEqual([])
    // Conta feita à mão, para não confiar só nas duas contas do código.
    const values = (kind: string) =>
      Object.fromEntries(checks.filter((c) => c.kind === kind).map((c) => [c.key, c.after]))
    expect(values('gasto 2026-11')).toEqual({ ana: 217, bruno: 150, caio: 333 })
    expect(values('gasto 2026-12')).toEqual({ ana: 240, bruno: 1080, caio: 1640 })
    expect(values('saldo')).toEqual({ ana: 843, bruno: 1070, caio: -1913, dora: 0 })
  })

  it('guarda os centavos da origem quando o arredondamento difere', () => {
    // 1,00 em 5:1 dá 0,83 + 0,17 na Casa 6 e daria 0,84 + 0,16 aqui.
    expect(doc('c2')).toMatchObject({
      shares: { ana: 83, bruno: 17 },
      split: { method: 'fixed', cents: { ana: 83, bruno: 17 } },
    })
    expect(doc('c5')).toMatchObject({
      split: { method: 'items' },
      shares: { bruno: 1000, caio: 1000 },
    })
  })

  it('converte pagadores, lista, estoque, cardápio e acordos', () => {
    expect(doc('c3')).toMatchObject({ description: 'Compra', totalCents: -400, payerId: 'caio' })
    expect(doc('c4')).toMatchObject({
      payers: [
        { personId: 'ana', cents: 500 },
        { personId: 'caio', cents: 460 },
      ],
    })
    expect(['s1', 's2', 's3'].map((id) => (doc(id) as { state: string }).state)).toEqual([
      'to_buy',
      'bought',
      'removed',
    ])
    expect(doc('inv1')).toMatchObject({ qty: 2.5, unit: 'kg', minQty: 1, location: 'pantry' })
    expect(doc('p1')).toBeUndefined()
    expect(doc('2026-12-14')).toMatchObject({ ingredients: 'Batata: 4 kg', prep: 'Lavar a salada' })
    expect(doc('2026-12-07')).toMatchObject({ days: { 1: { dish: 'Arroz de forno' } } })
    expect(doc('acordo_1')).toMatchObject({
      participantUids: ['dono'],
      history: [{ text: 'Silêncio depois das 23h.', date: '2026-09-01' }],
    })
  })

  it('repetir dá exatamente os mesmos registros', () => {
    expect(planMigration(readOldBackup(example()), 'espaco', 'dono')).toEqual(plan)
  })

  it('compra sem pagamento fechado e pessoa desconhecida impedem a migração', () => {
    const broken = readOldBackup(example())
    broken.purchases[0]!.paidBy![0]!.amountCents = 900
    broken.settlements[0]!.toPersonId = 'ninguem'
    const result = planMigration(broken, 'espaco', 'dono')
    expect(result.blocked.map(({ id }) => id)).toEqual(['c1', 'a1'])
    // O relatório também acusa: a Casa 6 contava esses valores.
    const different = compareMigration(broken, storedBy(result)).filter((c) => c.before !== c.after)
    expect(different.length).toBeGreaterThan(0)
  })

  it('lê a cópia feita direto do Firestore e recusa outro arquivo', () => {
    const text = (stringValue: string) => ({ stringValue })
    const people = [{ mapValue: { fields: { id: text('ana'), name: text('Ana') } } }]
    const raw = {
      exportedAt: '2026-12-20T10:00:00Z',
      collections: {
        config: {
          household: {
            fields: { currency: text('EUR'), people: { arrayValue: { values: people } } },
          },
        },
        shoppingList: { s1: { fields: { name: text('Sal'), state: text('Sugerido') } } },
      },
    }
    const read = readOldBackup(raw)
    expect(read.household.people).toEqual([{ id: 'ana', name: 'Ana' }])
    expect(planMigration(read, 'e', 'u')).toMatchObject({ blocked: [], docs: { length: 2 } })
    expect(() => readOldBackup({ notas: [] })).toThrow('não parece um backup da Casa 6')
  })
})
