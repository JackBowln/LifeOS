<script setup lang="ts">
import { computed, ref } from 'vue'
import { Minus, Plus } from 'lucide-vue-next'
import { parseChart, transposeChord } from '@/core/music/chart.logic'
import Button from '@/shared/ui/Button.vue'

/** Cifra com troca de tom. O tom escolhido vale só nesta tela: o texto guardado não muda. */
const props = defineProps<{ chart: string }>()
const semitones = ref(0)

const lines = computed(() => parseChart(props.chart))
const hasChords = computed(() =>
  lines.value.some(
    (line) => line.kind === 'line' && line.words.some((word) => word.some(({ chord }) => chord)),
  ),
)
const toneText = computed(() => {
  const steps = Math.abs(semitones.value)
  if (steps === 0) return 'Tom original'
  return `${steps} ${steps === 1 ? 'semitom' : 'semitons'} ${semitones.value > 0 ? 'acima' : 'abaixo'}`
})
</script>

<template>
  <div class="space-y-4">
    <div v-if="hasChords" class="flex flex-wrap items-center gap-2" role="group" aria-label="Tom">
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="Descer meio tom"
        title="Descer meio tom"
        :disabled="semitones <= -11"
        @click="semitones -= 1"
      >
        <Minus class="size-4" aria-hidden="true" />
      </Button>
      <span class="min-w-32 text-center text-sm tabular-nums" role="status">{{ toneText }}</span>
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="Subir meio tom"
        title="Subir meio tom"
        :disabled="semitones >= 11"
        @click="semitones += 1"
      >
        <Plus class="size-4" aria-hidden="true" />
      </Button>
      <Button v-if="semitones !== 0" variant="ghost" size="sm" @click="semitones = 0">
        Voltar ao original
      </Button>
    </div>

    <div class="text-base" data-testid="cifra">
      <template v-for="(line, index) in lines" :key="index">
        <h3
          v-if="line.kind === 'section'"
          class="pt-3 pb-1 font-display text-sm font-semibold text-muted-foreground"
        >
          {{ line.text }}
        </h3>
        <!-- Tablatura não quebra: rola para o lado, e o foco permite rolar pelo teclado. -->
        <pre
          v-else-if="line.kind === 'tab'"
          class="overflow-x-auto font-mono text-sm leading-5"
          tabindex="0"
          aria-label="Tablatura"
          role="region"
          >{{ line.text }}</pre>
        <div v-else-if="line.kind === 'blank'" class="h-4" />
        <p v-else class="flex flex-wrap items-end pb-1">
          <span v-for="(word, w) in line.words" :key="w" class="inline-flex max-w-full items-end">
            <span v-for="(part, p) in word" :key="p" class="flex min-w-0 flex-col">
              <span
                v-if="part.chord"
                class="pr-2 text-sm leading-5 font-semibold whitespace-nowrap text-primary"
                >{{ transposeChord(part.chord, semitones) }}</span
              >
              <span v-if="part.text" class="leading-6 whitespace-pre-wrap">{{ part.text }}</span>
            </span>
          </span>
        </p>
      </template>
    </div>
  </div>
</template>
