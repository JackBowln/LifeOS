<script setup lang="ts">
import { computed } from 'vue'
import { Pause, Play } from 'lucide-vue-next'
import { spotifyTrackIdFrom } from '@/core/music/chart.logic'
import { useMusicStore } from '@/core/music/music.store'
import Button from '@/shared/ui/Button.vue'

/** Toca ou pausa esta faixa no Spotify da pessoa. Só aparece com a permissão de controle. */
const props = defineProps<{ trackId: string | null }>()
const music = useMusicStore()

const isCurrent = computed(
  () => !!props.trackId && spotifyTrackIdFrom(music.spotify?.track?.url ?? '') === props.trackId,
)
const canPlay = computed(
  () => !!props.trackId && !!music.spotify?.canControl && !music.spotify.issue,
)
const isPlaying = computed(() => isCurrent.value && music.spotify?.state === 'playing')

function toggle(): void {
  if (isPlaying.value) void music.controlSpotify('pause')
  // Pausada nesta mesma faixa: retoma de onde parou, em vez de recomeçar.
  else if (isCurrent.value && music.spotify?.state === 'paused') void music.controlSpotify('play')
  else void music.controlSpotify('play', props.trackId!)
}
</script>

<template>
  <Button v-if="canPlay" size="sm" :busy="music.spotifyBusy" @click="toggle">
    <Pause v-if="isPlaying" class="size-4" aria-hidden="true" />
    <Play v-else class="size-4" aria-hidden="true" />
    {{ isPlaying ? 'Pausar' : 'Tocar no Spotify' }}
  </Button>
</template>
