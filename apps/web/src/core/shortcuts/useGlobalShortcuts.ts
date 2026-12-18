import { onMounted, onBeforeUnmount } from 'vue'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { isSidebarShortcut } from './sidebar-shortcut'

export type ShortcutHandler = () => void

/**
 * Registra atalhos globais: Cmd/Ctrl+K (paleta) e Cmd/Ctrl+Shift+S (menu lateral). Respeita a
 * preferência do usuário: quando desativados, nenhum atalho intercepta o teclado (útil com leitores de tela).
 */
export function useGlobalShortcuts(
  onCommandPalette: ShortcutHandler,
  onToggleSidebar: ShortcutHandler,
): void {
  const preferences = usePreferencesStore()

  function onKeydown(event: KeyboardEvent): void {
    if (!preferences.prefs.shortcutsEnabled) return
    const target = event.target instanceof HTMLElement ? event.target : null
    if (isSidebarShortcut(event, target)) {
      event.preventDefault()
      onToggleSidebar()
      return
    }
    const isPaletteKey =
      (event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'k'
    if (!isPaletteKey) return
    event.preventDefault()
    onCommandPalette()
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}
