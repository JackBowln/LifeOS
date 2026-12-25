<script setup lang="ts">
import { Pause, Play } from 'lucide-vue-next'
import {
  SPOTIFY_STATE_LABEL,
  issueText,
  primaryAction,
  showsControls,
} from '@/core/integrations/spotify.logic'
import { useMusicStore } from '@/core/music/music.store'
import Button from '@/shared/ui/Button.vue'
import CoverImage from '@/shared/ui/CoverImage.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import SpotifyIcon from '@/shared/ui/SpotifyIcon.vue'

/** O que toca no Spotify. A consulta periódica fica na página, que sabe se o cartão está visível. */
const music = useMusicStore()
</script>

<template>
  <template v-if="music.spotify?.connected && !music.spotify.issue">
    <p
      class="flex items-center gap-2 text-xs font-medium text-muted-foreground"
      data-testid="hoje-musica-estado"
    >
      <SpotifyIcon />
      <span class="sr-only">Spotify:</span>
      {{ SPOTIFY_STATE_LABEL[music.spotify.state] }}
    </p>
    <div v-if="music.spotify.track" class="flex items-start gap-3">
      <CoverImage
        :src="music.spotify.track.imageUrl"
        :label="`Capa de ${music.spotify.track.album ?? music.spotify.track.name}`"
        missing-label="Sem capa"
        class="size-16"
      />
      <p class="min-w-0 break-words text-sm">
        <a
          v-if="music.spotify.track.url"
          :href="music.spotify.track.url"
          target="_blank"
          rel="noopener noreferrer"
          class="font-medium underline underline-offset-4"
          >{{ music.spotify.track.name
          }}<span class="sr-only"> (abre no Spotify, em nova aba)</span></a
        >
        <span v-else class="font-medium">{{ music.spotify.track.name }}</span>
        <span class="mt-0.5 block text-muted-foreground">{{ music.spotify.track.artist }}</span>
      </p>
    </div>
    <p v-else class="text-sm text-muted-foreground">Nada tocando e sem histórico recente.</p>
    <Button
      v-if="showsControls(music.spotify)"
      variant="outline"
      size="sm"
      :disabled="music.spotifyBusy"
      @click="music.controlSpotify(primaryAction(music.spotify.state))"
    >
      <Pause
        v-if="primaryAction(music.spotify.state) === 'pause'"
        class="size-4"
        aria-hidden="true"
      />
      <Play v-else class="size-4" aria-hidden="true" />
      {{ primaryAction(music.spotify.state) === 'pause' ? 'Pausar' : 'Reproduzir' }}
    </Button>
  </template>
  <p v-else-if="music.spotify?.issue" class="text-sm text-destructive">
    {{ issueText(music.spotify.issue) }}
  </p>
  <p v-else-if="music.spotify" class="text-sm text-muted-foreground">
    Spotify não conectado. Conecte em Música para ver o que está tocando.
  </p>
  <p v-else-if="music.spotifyError" class="text-sm text-destructive">
    {{ music.spotifyError }}
  </p>
  <Skeleton v-else label="Carregando música…" :count="2" block-class="h-5" />
</template>
