import { describe, expect, it } from 'vitest'
import { isSidebarShortcut, type ShortcutEvent } from './sidebar-shortcut'

const press = (overrides: Partial<ShortcutEvent> = {}): ShortcutEvent => ({
  key: 'S',
  metaKey: false,
  ctrlKey: true,
  altKey: false,
  shiftKey: true,
  ...overrides,
})
const body = { tagName: 'BODY', isContentEditable: false }

describe('atalho do menu lateral', () => {
  it('aceita Ctrl ou Cmd com Shift+S fora de campos de edição', () => {
    expect(isSidebarShortcut(press(), body)).toBe(true)
    expect(isSidebarShortcut(press({ ctrlKey: false, metaKey: true }), null)).toBe(true)
  })

  it('ignora combinações parecidas e teclas de outro uso', () => {
    expect(isSidebarShortcut(press({ shiftKey: false }), body)).toBe(false)
    expect(isSidebarShortcut(press({ altKey: true }), body)).toBe(false)
    expect(isSidebarShortcut(press({ key: 'k' }), body)).toBe(false)
    expect(isSidebarShortcut(press({ ctrlKey: false }), body)).toBe(false)
  })

  it('não dispara enquanto a pessoa digita em campo, área de texto ou editor', () => {
    expect(isSidebarShortcut(press(), { tagName: 'TEXTAREA', isContentEditable: false })).toBe(
      false,
    )
    expect(isSidebarShortcut(press(), { tagName: 'INPUT', isContentEditable: false })).toBe(false)
    expect(isSidebarShortcut(press(), { tagName: 'DIV', isContentEditable: true })).toBe(false)
  })
})
