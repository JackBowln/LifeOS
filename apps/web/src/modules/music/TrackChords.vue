<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { SongChords } from '@lifeos/contracts'
import { songChords } from '@/core/integrations/integrations.api'
import { partLines } from '@/core/music/track'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import SongChart from './SongChart.vue'

/** Acordes da base privada (ADR-156). Conta sem acesso não vê nada aqui: resta colar a cifra. */
const props = defineProps<{ trackId: string }>()

const result = ref<SongChords | null>(null)
const error = ref<string | null>(null)
const lines = computed(() =>
  result.value?.status === 'found' ? partLines(result.value.parts) : [],
)
const hasParts = computed(() => lines.value.some((line) => line.kind === 'section'))

async function load(): Promise<void> {
  const { trackId } = props
  result.value = error.value = null
  try {
    const found = await songChords(trackId)
    if (trackId === props.trackId) result.value = found
  } catch (cause) {
    if (trackId === props.trackId) error.value = (cause as Error).message
  }
}
watch(() => props.trackId, load, { immediate: true })
</script>

<template>
  <div v-if="error" class="flex flex-wrap items-center gap-2 text-sm">
    <p role="alert" class="text-destructive">Acordes: {{ error }}</p>
    <Button variant="outline" size="sm" @click="load">Tentar de novo</Button>
  </div>
  <Skeleton v-else-if="!result" label="Procurando os acordes…" :count="1" block-class="h-24" />
  <p v-else-if="result.status === 'not_found'" class="text-sm">Não achei os acordes desta faixa.</p>
  <div v-else-if="result.status === 'found'" class="space-y-4">
    <p class="text-sm text-muted-foreground">
      <template v-if="hasParts">Acordes enviados por usuários, por parte da música.</template>
      <template v-else>
        Acordes enviados por usuários. A base não diz o que é verso ou refrão nesta música.
      </template>
      Não estão alinhados à letra e podem ter erros.
    </p>
    <SongChart :lines="lines" />
    <p class="text-xs text-muted-foreground">
      Fonte:
      <a
        href="https://arxiv.org/abs/2410.22046"
        target="_blank"
        rel="noopener noreferrer"
        class="underline underline-offset-4"
        >Chordonomicon, de Kantarelis e outros (nova aba)</a
      >, CC BY-NC 4.0, com a escrita dos acordes adaptada.
    </p>
  </div>
</template>
