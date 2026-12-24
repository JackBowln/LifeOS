<script setup lang="ts">
import { computed } from 'vue'
import { describeShape, type ChordShape } from '@/core/music/chord-shapes'

/** Desenho de um acorde: cordas da 6ª (esquerda) à 1ª, quatro casas, dedos e pestana. */
const props = defineProps<{ name: string; shape: ChordShape }>()

const FRETS = 4
const x = (string: number) => 16 + string * 12
const y = (fret: number) => 16 + fret * 18

const barres = computed(() =>
  props.shape.barres.map((fret) => ({
    fret,
    from: props.shape.frets.indexOf(fret),
    to: props.shape.frets.lastIndexOf(fret),
  })),
)
</script>

<template>
  <svg
    viewBox="0 0 92 92"
    class="h-23 w-23"
    role="img"
    :aria-label="`${name}: ${describeShape(shape)}`"
  >
    <g stroke="currentColor" class="text-muted-foreground">
      <line
        v-for="fret in FRETS + 1"
        :key="`casa-${fret}`"
        :x1="x(0)"
        :x2="x(5)"
        :y1="y(fret - 1)"
        :y2="y(fret - 1)"
        :stroke-width="fret === 1 && shape.baseFret === 1 ? 3 : 1"
      />
      <line
        v-for="string in 6"
        :key="`corda-${string}`"
        :x1="x(string - 1)"
        :x2="x(string - 1)"
        :y1="y(0)"
        :y2="y(FRETS)"
      />
    </g>
    <text v-if="shape.baseFret > 1" :x="x(5) + 8" :y="y(0) + 13" font-size="10" fill="currentColor">
      {{ shape.baseFret }}ª
    </text>
    <line
      v-for="barre in barres"
      :key="`pestana-${barre.fret}`"
      :x1="x(barre.from)"
      :x2="x(barre.to)"
      :y1="y(barre.fret) - 9"
      :y2="y(barre.fret) - 9"
      stroke="currentColor"
      stroke-width="10"
      stroke-linecap="round"
    />
    <g v-for="(fret, string) in shape.frets" :key="string" text-anchor="middle" font-size="9">
      <text v-if="fret < 0" :x="x(string)" y="10" fill="currentColor">X</text>
      <circle
        v-else-if="fret === 0"
        :cx="x(string)"
        cy="7"
        r="3"
        fill="none"
        stroke="currentColor"
      />
      <template v-else>
        <circle :cx="x(string)" :cy="y(fret) - 9" r="5.5" fill="currentColor" />
        <text
          v-if="shape.fingers[string]"
          :x="x(string)"
          :y="y(fret) - 6"
          fill="var(--color-background)"
        >
          {{ shape.fingers[string] }}
        </text>
      </template>
    </g>
  </svg>
</template>
