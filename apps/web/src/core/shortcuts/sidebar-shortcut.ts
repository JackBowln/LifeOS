/** Cmd/Ctrl+Shift+S alterna o menu lateral (ADR-061). Não dispara enquanto a pessoa digita. */
export interface ShortcutEvent {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
}

export interface EditTarget {
  tagName: string
  isContentEditable: boolean
}

const FIELD_TAGS = ['INPUT', 'TEXTAREA', 'SELECT']

export function isSidebarShortcut(event: ShortcutEvent, target: EditTarget | null): boolean {
  if (!(event.metaKey || event.ctrlKey) || event.altKey || !event.shiftKey) return false
  if (event.key.toLowerCase() !== 's') return false
  if (!target) return true
  return !(FIELD_TAGS.includes(target.tagName) || target.isContentEditable)
}
