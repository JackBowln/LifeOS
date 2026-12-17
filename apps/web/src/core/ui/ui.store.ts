import { defineStore } from 'pinia'
import { ref } from 'vue'

/** Estado de interface compartilhado entre atalhos globais e o shell (ex.: paleta de comandos). */
export const useUiStore = defineStore('ui', () => {
  const paletteOpen = ref(false)

  function openPalette(): void {
    paletteOpen.value = true
  }

  function setPaletteOpen(value: boolean): void {
    paletteOpen.value = value
  }

  return { paletteOpen, openPalette, setPaletteOpen }
})
