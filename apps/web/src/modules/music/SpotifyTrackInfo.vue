<script setup lang="ts">
import { computed } from 'vue'
import { useMusicStore } from '@/core/music/music.store'
import { showsControls } from '@/core/integrations/spotify.logic'

/** Link da faixa no Spotify e o que falta para tocar daqui. */
const props = defineProps<{ trackId: string | null; title: string; artist: string }>()
const music = useMusicStore()

const url = computed(() =>
  props.trackId
    ? `https://open.spotify.com/track/${props.trackId}`
    : `https://open.spotify.com/search/${encodeURIComponent(`${props.title} ${props.artist}`.trim())}`,
)
</script>

<template>
  <div class="space-y-1 text-sm">
    <a
      :href="url"
      target="_blank"
      rel="noopener noreferrer"
      class="inline-block underline underline-offset-4"
    >
      {{ trackId ? 'Abrir no Spotify' : 'Procurar no Spotify' }} (nova aba)
    </a>
    <template v-if="music.spotify?.connected">
      <p v-if="!trackId" class="text-xs text-muted-foreground">
        Para tocar daqui, cole o link da faixa em Editar.
      </p>
      <p v-else-if="!music.spotify.canControl" class="text-xs text-muted-foreground">
        Para tocar daqui, permita o controle de reprodução na página Música.
      </p>
      <p
        v-else-if="!music.spotify.issue && !showsControls(music.spotify)"
        class="text-xs text-muted-foreground"
      >
        Deixe o Spotify aberto em um aparelho antes de tocar.
      </p>
    </template>
    <p v-if="trackId && music.spotifyError" role="alert" class="text-destructive">
      {{ music.spotifyError }}
    </p>
  </div>
</template>
