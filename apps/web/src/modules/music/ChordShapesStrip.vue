<script setup lang="ts">
import { onMounted, shallowRef, ref } from 'vue'
import { loadChordShapes, shapeOf, type ChordShapes } from '@/core/music/chord-shapes'
import Button from '@/shared/ui/Button.vue'
import ChordDiagram from './ChordDiagram.vue'

/** Desenhos dos acordes de uma música (ADR-129). Não sabe de onde vieram: cifra colada ou base. */
defineProps<{ chords: readonly string[] }>()

const shapes = shallowRef<ChordShapes | null>(null)
const failed = ref(false)

async function load(): Promise<void> {
  failed.value = false
  try {
    shapes.value = await loadChordShapes()
  } catch {
    failed.value = true
  }
}
onMounted(load)
</script>

<template>
  <div class="space-y-2">
    <h3 class="text-sm font-semibold">Acordes desta música</h3>
    <div v-if="failed" role="alert" class="flex flex-wrap items-center gap-2 text-sm">
      <p class="text-destructive">Não foi possível carregar os desenhos dos acordes.</p>
      <Button variant="outline" size="sm" @click="load">Tentar de novo</Button>
    </div>
    <!-- No celular rola para o lado, e o foco permite rolar pelo teclado. -->
    <div
      v-else
      role="region"
      aria-label="Desenhos dos acordes"
      tabindex="0"
      class="overflow-x-auto"
      :aria-busy="!shapes"
    >
      <ul class="flex w-max gap-3 sm:w-auto sm:flex-wrap">
        <li v-for="chord in chords" :key="chord" class="w-23 text-center text-sm">
          <p class="font-semibold">{{ chord }}</p>
          <div class="flex h-23 items-center justify-center">
            <template v-if="shapes">
              <ChordDiagram
                v-if="shapeOf(shapes, chord)"
                :name="chord"
                :shape="shapeOf(shapes, chord)!"
              />
              <p v-else class="text-muted-foreground">sem desenho</p>
            </template>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>
