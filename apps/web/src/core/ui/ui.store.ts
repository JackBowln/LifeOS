import { defineStore } from 'pinia'
import { ref } from 'vue'

/** Estado de interface compartilhado entre atalhos globais e o shell (ex.: paleta de comandos). */
export const useUiStore = defineStore('ui', () => {
  const paletteOpen = ref(false)
  /** Só o conteúdo em edição na tela. Quem liga desliga ao sair (ADR-106). */
  const focusMode = ref(false)

  function openPalette(): void {
    paletteOpen.value = true
  }

  function setPaletteOpen(value: boolean): void {
    paletteOpen.value = value
  }

  function setFocusMode(value: boolean): void {
    focusMode.value = value
  }

  return { paletteOpen, focusMode, openPalette, setPaletteOpen, setFocusMode }
})
