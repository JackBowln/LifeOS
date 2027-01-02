<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from 'vue'
import { unpackScore } from '@/core/music/score-file'
import {
  createScoreView,
  loadScoreEngine,
  readScore,
  type Score,
  type ScoreView,
} from '@/core/music/score-engine'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** Partitura ou tablatura desenhada. O papel é sempre branco: o desenho é preto. */
const props = defineProps<{ data: string; title: string }>()
const paper = useTemplateRef<HTMLElement>('paper')
const score = shallowRef<Score | null>(null)
const track = ref(0)
const status = ref<'loading' | 'ready' | 'error'>('loading')
let view: ScoreView | null = null
let gone = false

async function load(): Promise<void> {
  status.value = 'loading'
  try {
    const engine = await loadScoreEngine()
    const parsed = readScore(engine, await unpackScore(props.data))
    if (gone || !paper.value) return
    view?.destroy()
    const narrow = paper.value.clientWidth < 640
    const created = await createScoreView(engine, paper.value, narrow ? 0.8 : 1)
    if (gone) return created.destroy()
    view = created
    view.error.on(() => (status.value = 'error'))
    view.renderFinished.on(() => (status.value = 'ready'))
    score.value = parsed
    draw()
  } catch {
    status.value = 'error'
  }
}

function draw(): void {
  if (score.value) view?.renderScore(score.value, [track.value])
}

const trackName = (index: number) =>
  score.value?.tracks[index]?.name.trim() || `Instrumento ${index + 1}`

onMounted(load)
onBeforeUnmount(() => {
  gone = true
  view?.destroy()
})
</script>

<template>
  <div class="space-y-3">
    <div v-if="score && score.tracks.length > 1" class="max-w-xs space-y-1">
      <label for="partitura-instrumento" class="text-sm font-medium">Instrumento</label>
      <select id="partitura-instrumento" v-model="track" :class="fieldClass" @change="draw">
        <option v-for="(_, index) in score.tracks" :key="index" :value="index">
          {{ trackName(index) }}
        </option>
      </select>
    </div>
    <p v-if="status === 'loading'" role="status" class="text-sm text-muted-foreground">
      Carregando a partitura…
    </p>
    <div v-else-if="status === 'error'" class="space-y-2">
      <p role="alert" class="text-sm text-destructive">
        Não foi possível mostrar a partitura agora. Confira a conexão.
      </p>
      <Button size="sm" variant="outline" @click="load">Tentar de novo</Button>
    </div>
    <div
      class="overflow-x-auto rounded-md bg-white p-2 text-black"
      role="img"
      :aria-label="score ? `Partitura de ${title}: ${trackName(track)}` : `Partitura de ${title}`"
    >
      <div ref="paper" />
    </div>
  </div>
</template>
