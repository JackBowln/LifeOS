import { describe, expect, it } from 'vitest'
import type { CasaProduct } from '@lifeos/contracts'
import {
  convertQty,
  expiryWarning,
  parseQty,
  parseStockText,
  purchaseToItems,
  stockChanges,
  stockRows,
  type StockRow,
} from './casa.stock'

const product = (over: Partial<CasaProduct>): CasaProduct => ({
  id: 'p1',
  workspaceId: 'ws1',
  name: 'Feijão',
  unit: 'kg',
  qty: 0.1,
  minQty: 1,
  location: 'pantry',
  active: true,
  schemaVersion: 1,
  createdBy: 'a',
  updatedBy: 'a',
  createdAt: '2026-12-22T10:00:00.000Z',
  updatedAt: '2026-12-22T10:00:00.000Z',
  version: 3,
  ...over,
})
const row = (over: Partial<StockRow>): StockRow => ({
  include: true,
  name: 'Feijão',
  qty: '1',
  unit: 'un',
  location: 'pantry',
  ...over,
})
const spoken = (text: string) =>
  parseStockText(text).map(({ name, qty, unit }) => `${qty ?? '?'} ${unit} ${name}`)

describe('parseQty', () => {
  it('aceita vírgula ou ponto e recusa texto, negativo e milhar ambíguo', () => {
    expect(parseQty(' 1,5 ')).toBe(1.5)
    expect(parseQty('0.500')).toBe(0.5)
    for (const text of ['', 'dois', '-1', '1.000', '1,2345', '9999999']) {
      expect(parseQty(text), text).toBeNull()
    }
  })
})

describe('parseStockText', () => {
  it('separa por vírgula e reconhece quantidade e unidade', () => {
    expect(spoken('2 quilos de batata, 1 litro de leite, meia dúzia de ovos, detergente')).toEqual([
      '2 kg batata',
      '1 l leite',
      '6 un ovos',
      '? un detergente',
    ])
  })

  it('separa pela próxima quantidade quando a fala vem sem vírgulas', () => {
    expect(spoken('dois quilos de arroz três latas de atum e uma garrafa de azeite')).toEqual([
      '2 kg arroz',
      '3 un atum',
      '1 un azeite',
    ])
  })

  it('aceita decimal com vírgula e quantidade depois do nome', () => {
    expect(spoken('arroz 5 kg, feijão 2,5kg, 1,5 litro de leite')).toEqual([
      '5 kg arroz',
      '2.5 kg feijão',
      '1.5 l leite',
    ])
  })

  it('entende meio, unidade colada e nome com "e"', () => {
    expect(spoken('dois e meio quilos de feijão\n500g de café; sal e pimenta')).toEqual([
      '2.5 kg feijão',
      '500 g café',
      '? un sal e pimenta',
    ])
    expect(spoken('meio quilo de queijo')).toEqual(['0.5 kg queijo'])
    expect(spoken('  ')).toEqual([])
  })
})

describe('revisão do estoque', () => {
  it('converte para a unidade do produto e deixa vazio o que não dá para converter', () => {
    expect(convertQty(500, 'g', 'kg')).toBe(0.5)
    expect(convertQty(2, 'un', 'kg')).toBeNull()
    const rows = stockRows(
      [
        { name: 'feijao', qty: 500, unit: 'g' },
        { name: 'Feijão', qty: 2, unit: 'un' },
      ],
      [product({})],
    )
    expect(rows.map((r) => [r.name, r.qty, r.unit])).toEqual([
      ['Feijão', '0,5', 'kg'],
      ['Feijão', '', 'kg'],
    ])
  })

  it('compra soma itens de mesmo nome', () => {
    const item = { unitCents: 100, discountCents: 0 }
    expect(
      purchaseToItems([
        { ...item, name: 'Leite', qty: 2 },
        { ...item, name: 'LEITE ', qty: 1 },
      ]),
    ).toEqual([{ name: 'Leite', qty: 3, unit: 'un' }])
  })

  it('compra soma ao estoque, contagem substitui, e produto arquivado volta', () => {
    const products = [product({ active: false })]
    const added = stockChanges([row({ name: 'feijão', qty: '0,2' })], products, 'add')
    expect(added).toMatchObject([
      { current: { id: 'p1' }, fields: { name: 'Feijão', qty: 0.3, minQty: 1, active: true } },
    ])
    expect(stockChanges([row({ qty: '0,2' })], products, 'set')).toMatchObject([
      { fields: { qty: 0.2 } },
    ])
  })

  it('ignora desmarcados e recusa nome repetido ou quantidade vazia', () => {
    const products = [product({})]
    expect(stockChanges([row({ include: false })], products, 'add')).toMatch(/Marque/)
    expect(stockChanges([row({}), row({ name: 'FEIJAO' })], products, 'add')).toMatch(/duas vezes/)
    expect(stockChanges([row({ qty: '' })], products, 'add')).toMatch(/em kg/)
    expect(
      stockChanges([row({ name: 'Sal' }), row({ include: false, qty: '' })], products, 'add'),
    ).toHaveLength(1)
  })

  it('prato feito desconta, sem passar do que há nem criar produto (LIFE-84)', () => {
    const products = [product({ qty: 1 })]
    expect(stockChanges([row({ qty: '0,7' })], products, 'take')).toMatchObject([
      { fields: { name: 'Feijão', qty: 0.3 } },
    ])
    expect(stockChanges([row({ qty: '2' })], products, 'take')).toBe(
      'Há só 1 kg de "Feijão" no estoque.',
    )
    expect(stockChanges([row({ name: 'Sal' })], products, 'take')).toMatch(/não está no estoque/)
    expect(stockChanges([row({})], [product({ active: false })], 'take')).toMatch(/não está/)
  })

  it('somar ou contar não apaga validade, categoria, marca nem dono (LIFE-80)', () => {
    const extras = { expiryDate: '2027-02-10', category: 'Grãos', brand: 'Boa', personId: 'ana' }
    for (const mode of ['add', 'set'] as const)
      expect(stockChanges([row({})], [product(extras)], mode)).toMatchObject([{ fields: extras }])
  })
})

describe('expiryWarning', () => {
  it('avisa do vencido e do que vence em até 7 dias, se ainda houver', () => {
    const warn = (expiryDate: string | null, qty = 1) =>
      expiryWarning(product({ expiryDate, qty }), '2027-01-02')
    expect(warn('2027-01-01')).toBe('Venceu há 1 dia')
    expect(warn('2027-01-09')).toBe('Vence em 7 dias')
    expect(warn('2027-01-10')).toBeNull()
    expect(warn(null)).toBeNull()
    expect(warn('2027-01-01', 0)).toBeNull()
  })
})
