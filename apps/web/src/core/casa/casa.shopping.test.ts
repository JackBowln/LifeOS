import { describe, expect, it } from 'vitest'
import type { CasaShoppingItem, CasaShoppingList } from '@lifeos/contracts'
import {
  boughtText,
  itemsOfList,
  itemsText,
  sameItems,
  shareText,
  visibleLists,
  whatsappUrl,
} from './casa.shopping'

const item = (name: string, createdAt: string, over: Partial<CasaShoppingItem> = {}) =>
  ({ id: name, name, qty: '', state: 'to_buy', createdAt, ...over }) as CasaShoppingItem
const list = (id: string, name: string, over: Partial<CasaShoppingList> = {}) =>
  ({ id, name, state: 'active', createdAt: '1', ...over }) as CasaShoppingList

describe('listas de compras (LIFE-120)', () => {
  it('a lista fixa existe sem documento, aceita outro nome e vem primeiro', () => {
    expect(visibleLists([])).toEqual([{ id: 'compras', name: 'Compras' }])
    const lists = visibleLists([
      list('b', 'Feira', { createdAt: '2' }),
      list('a', 'Farmácia'),
      list('c', 'Antiga', { state: 'removed' }),
      list('compras', 'Mercado', { createdAt: '3' }),
    ])
    expect(lists.map(({ name }) => name)).toEqual(['Mercado', 'Farmácia', 'Feira'])
  })

  it('item sem lista é da fixa; removido some e comprado vai para o fim', () => {
    const shopping = [
      item('Pão', '1', { state: 'bought' }),
      item('Leite', '3'),
      item('Arroz', '2'),
      item('Sal', '0', { state: 'removed' }),
      item('Dipirona', '1', { listId: 'a' }),
    ]
    const names = (id: string) => itemsOfList(shopping, id).map(({ name }) => name)
    expect(names('compras')).toEqual(['Arroz', 'Leite', 'Pão'])
    expect(names('a')).toEqual(['Dipirona'])
    expect(boughtText(itemsOfList(shopping, 'compras'))).toBe('1 de 3 comprados')
  })

  it('o texto separa o que falta do que já foi comprado', () => {
    const rice = item('Arroz', '1', { qty: '2 kg' })
    const bread = item('Pão', '2', { state: 'bought' })
    expect(shareText('Mercado', [rice, bread])).toBe(
      'Mercado\n\nFalta comprar:\n• Arroz (2 kg)\n\nJá comprado:\n• Pão',
    )
    expect(shareText('Mercado', [rice])).not.toContain('Já comprado')
  })

  it('no WhatsApp: negrito, tópicos e comprado riscado, sem perder acento nem símbolo', () => {
    const url = new URL(
      whatsappUrl('Mercado & Cia', [
        item('Pão', '1', { state: 'bought' }),
        item('Arroz #1', '2', { qty: '2 kg' }),
      ]),
    )
    expect(url.origin + url.pathname).toBe('https://wa.me/')
    expect([...url.searchParams]).toEqual([
      ['text', '*Mercado & Cia*\n\n*Falta comprar*\n- Arroz #1 (2 kg)\n\n*Já comprado*\n- ~Pão~'],
    ])
  })

  it('percebe qualquer mudança na lista conferida (LIFE-121)', () => {
    const checked = [item('Arroz', '1', { qty: '2 kg' }), item('Pão', '2', { state: 'bought' })]
    const [rice, bread] = checked as [CasaShoppingItem, CasaShoppingItem]
    expect(sameItems(checked, [{ ...rice, version: 9 }, bread])).toBe(true)
    expect(sameItems(checked, [rice])).toBe(false)
    expect(sameItems(checked, [rice, { ...bread, state: 'to_buy' }])).toBe(false)
    expect(sameItems(checked, [{ ...rice, qty: '1 kg' }, bread])).toBe(false)
    expect(itemsText(checked)).toBe('Arroz (2 kg), Pão')
  })
})
