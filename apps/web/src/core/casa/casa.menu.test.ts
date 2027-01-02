import { describe, expect, it } from 'vitest'
import type { CasaProduct, CasaShoppingItem } from '@lifeos/contracts'
import {
  dishItems,
  isEmptyMenu,
  menuFields,
  menuListEntries,
  menuListRows,
  mondayOf,
  readIngredients,
} from './casa.menu'

const WEEK = '2026-12-21'
const listed = (over: Partial<CasaShoppingItem>): CasaShoppingItem => ({
  id: 'x',
  workspaceId: 'ws1',
  name: 'Pão',
  qty: '',
  state: 'to_buy',
  schemaVersion: 1,
  createdBy: 'a',
  updatedBy: 'a',
  createdAt: '2026-12-20T10:00:00.000Z',
  updatedAt: '2026-12-20T10:00:00.000Z',
  version: 0,
  ...over,
})
const items = (...names: string[]) => names.map((name) => ({ name, qty: '' }))
const ids = (entries: ReturnType<typeof menuListEntries>) => entries.map(({ id }) => id)

describe('cardápio (LIFE-63)', () => {
  it('a semana começa na segunda, inclusive na virada do ano', () => {
    expect(['2026-12-21', '2026-12-27', '2027-01-01'].map(mondayOf)).toEqual([
      WEEK,
      WEEK,
      '2026-12-28',
    ])
  })

  it('lê ingredientes por linha e junta os repetidos', () => {
    expect(readIngredients('- Batata: 2 kg\n\nAlho\nbatátá: 500 g\n* Leite:1 L')).toEqual([
      { name: 'Batata', qty: '2 kg + 500 g' },
      { name: 'Alho', qty: '' },
      { name: 'Leite', qty: '1 L' },
    ])
    expect(readIngredients(': 2 kg')).toContain('Falta o nome')
    expect(readIngredients(`Sal: ${'x'.repeat(41)}`)).toContain('40 letras')
    expect(readIngredients(Array.from({ length: 51 }, (_, n) => `Item ${n}`).join('\n'))).toContain(
      'até 50',
    )
  })

  it('marca o que já está na lista e mostra o estoque', () => {
    const product = { name: 'Leite', qty: 1.5, unit: 'l', active: true } as CasaProduct
    const rows = menuListRows(
      items('pao', 'Leite', 'Ovos'),
      [listed({}), listed({ id: 'y', name: 'Ovos', state: 'bought' })],
      [product],
      'compras',
    )
    expect(rows.map(({ onList, stock }) => [onList, stock])).toEqual([
      [true, null],
      [false, '1,5 L'],
      [false, null],
    ])
  })

  it('não duplica: pula o que está na lista e reaproveita o item já comprado', () => {
    const bought = listed({
      id: `cardapio-${WEEK}-ovos`,
      name: 'Ovos',
      state: 'bought',
      version: 3,
    })
    const entries = menuListEntries(
      WEEK,
      items('Pão', 'Ovos', 'Alho'),
      [listed({}), bought],
      'compras',
    )
    expect(ids(entries)).toEqual([`cardapio-${WEEK}-ovos`, `cardapio-${WEEK}-alho`])
    expect(entries.map(({ current }) => current)).toEqual([bought, null])
  })

  it('nomes diferentes nunca ocupam o mesmo lugar', () => {
    const long = 'a'.repeat(60)
    const entries = menuListEntries(WEEK, items(`${long}1`, `${long}2`, '米', '塩'), [], 'compras')
    expect(new Set(ids(entries)).size).toBe(4)
    expect(ids(entries).every((id) => /^[A-Za-z0-9_-]{1,80}$/.test(id))).toBe(true)
    const other = listed({ id: `cardapio-${WEEK}-sal-grosso`, name: 'Sal/grosso' })
    expect(ids(menuListEntries(WEEK, items('Sal grosso'), [other], 'compras'))).toEqual([
      `cardapio-${WEEK}-sal-grosso-2`,
    ])
  })

  it('cada lista decide o que já tem, sem tirar o item da outra (LIFE-120)', () => {
    const market = listed({ id: `cardapio-${WEEK}-ovos`, name: 'Ovos', listId: 'feira' })
    expect(menuListRows(items('Ovos'), [market], [], 'feira')[0]!.onList).toBe(true)
    expect(menuListRows(items('Ovos'), [market], [], 'compras')[0]!.onList).toBe(false)
    expect(menuListEntries(WEEK, items('Ovos'), [market], 'compras')).toMatchObject([
      { id: `cardapio-${WEEK}-ovos-2`, current: null },
    ])
    const gone = { ...market, state: 'removed' as const }
    expect(menuListEntries(WEEK, items('Ovos'), [gone], 'compras')).toMatchObject([
      { id: gone.id, current: gone },
    ])
  })

  it('reconhece o cardápio vazio', () => {
    expect(isEmptyMenu(menuFields(null))).toBe(true)
    expect(isEmptyMenu({ ...menuFields(null), prep: 'Feijão de molho' })).toBe(false)
  })
})

describe('prato feito (LIFE-84)', () => {
  const product = (name: string, over: Partial<CasaProduct> = {}): CasaProduct => ({
    ...listed({}),
    name,
    unit: 'kg',
    qty: 3,
    minQty: null,
    location: 'pantry',
    active: true,
    ...over,
  })
  const menu = {
    ...menuFields(null),
    ingredients: 'Frango: 1,3 kg\nBatata: 2 kg\nAlho: a gosto\nSal\nCebola: 1 kg',
  }
  menu.days[0]!.dish = 'Frango com batata e alho'
  menu.days[1]!.dish = 'Sopa de batatas'

  it('sugere só o que está no estoque, e a quantidade só se o prato for o único a usar', () => {
    const products = [
      product('frango'),
      product('Batata'),
      product('Alho'),
      product('Cebola'),
      product('Sal', { qty: 0 }),
    ]
    expect(dishItems(menu, 0, products)).toEqual([
      { name: 'Frango', qty: 1.3, unit: 'kg', include: true },
      { name: 'Batata', qty: null, unit: 'kg', include: true },
      { name: 'Alho', qty: null, unit: 'un', include: true },
      { name: 'Cebola', qty: null, unit: 'kg', include: false },
    ])
    expect(dishItems(menu, 1, [product('Frango', { active: false })])).toEqual([])
  })
})
