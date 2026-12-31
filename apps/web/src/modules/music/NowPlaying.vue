<script setup lang="ts">
import { Pause, Play, RefreshCw, SkipBack, SkipForward } from 'lucide-vue-next'
import type { SpotifyPlayback } from '@lifeos/contracts'
import {
  SPOTIFY_STATE_LABEL,
  issueText,
  primaryAction,
  showsControls,
} from '@/core/integrations/spotify.logic'
import { useMusicStore } from '@/core/music/music.store'
import Button from '@/shared/ui/Button.vue'
import CoverImage from '@/shared/ui/CoverImage.vue'
import SpotifyIcon from '@/shared/ui/SpotifyIcon.vue'
import { sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import TrackLink from './TrackLink.vue'
import { formatListenTime } from './listen-time'

/** Destaque da página: a faixa atual do Spotify, com capa inteira e controle (ADR-136). */
defineProps<{ playback: SpotifyPlayback; linking: boolean }>()
const emit = defineEmits<{ connect: [access: 'read' | 'control'] }>()
const music = useMusicStore()

function refresh(): void {
  void music.loadSpotify()
  void music.loadSpotifyRecent()
}
</script>

<template>
  <section aria-labelledby="musica-spotify" :class="sectionClass" class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="musica-spotify" :class="sectionTitleClass"><SpotifyIcon />Spotify</h2>
      <Button variant="outline" size="sm" :busy="music.spotifyBusy" @click="refresh">
        <RefreshCw class="size-4" aria-hidden="true" />
        Atualizar
      </Button>
    </div>
    <template v-if="playback.issue">
      <p v-if="issueText(playback.issue)" role="alert" class="text-sm text-destructive">
        {{ issueText(playback.issue) }}
      </p>
      <Button size="sm" :busy="linking" @click="emit('connect', 'read')">Reconectar Spotify</Button>
    </template>
    <template v-else>
      <div class="flex flex-col gap-5 sm:flex-row sm:gap-8">
        <CoverImage
          v-if="playback.track"
          :src="playback.track.imageUrl"
          :label="`Capa de ${playback.track.album ?? playback.track.name}`"
          missing-label="Sem capa"
          class="size-48 md:size-56"
        />

        <div class="min-w-0 flex-1 space-y-2">
          <p class="text-sm text-muted-foreground" data-testid="spotify-estado">
            {{ SPOTIFY_STATE_LABEL[playback.state] }}
          </p>
          <template v-if="playback.track">
            <p class="text-3xl font-bold tracking-tight text-balance break-words">
              {{ playback.track.name }}
            </p>
            <div class="flex items-center gap-3 py-1 text-sm">
              <CoverImage
                :src="playback.track.mainArtist?.imageUrl ?? null"
                :label="`Foto de ${playback.track.mainArtist?.name}`"
                missing-label="Sem foto do artista"
                class="size-12"
              />
              <span class="min-w-0">
                <span class="block text-base font-medium break-words">{{
                  playback.track.artist
                }}</span>
                <a
                  v-if="playback.track.mainArtist"
                  :href="playback.track.mainArtist.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-xs underline underline-offset-4"
                >
                  Ver {{ playback.track.mainArtist.name }} no Spotify (nova aba)
                </a>
              </span>
            </div>
            <p v-if="playback.track.album" class="break-words text-sm text-muted-foreground">
              {{ playback.track.album }}
            </p>
          </template>
          <p v-else class="text-sm text-muted-foreground">Nada tocando e sem histórico recente.</p>
          <p
            v-if="playback.state === 'last' && playback.playedAt"
            class="text-xs text-muted-foreground"
          >
            Ouvida em {{ formatListenTime(playback.playedAt) }}. Não é reprodução ao vivo.
          </p>
          <p class="text-xs text-muted-foreground">
            Atualizado às {{ formatListenTime(playback.fetchedAt) }}
          </p>
          <div v-if="playback.track" class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <TrackLink :track="playback.track" />
            <a
              v-if="playback.track.url"
              :href="playback.track.url"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-block text-sm underline underline-offset-4"
            >
              Abrir no Spotify (nova aba)
            </a>
          </div>
        </div>
      </div>

      <div
        v-if="showsControls(playback)"
        class="flex flex-wrap gap-2"
        role="group"
        aria-label="Controles de reprodução"
      >
        <Button
          variant="outline"
          size="sm"
          :disabled="music.spotifyBusy"
          @click="music.controlSpotify('previous')"
        >
          <SkipBack class="size-4" aria-hidden="true" />
          Anterior
        </Button>
        <Button
          size="sm"
          :disabled="music.spotifyBusy"
          @click="music.controlSpotify(primaryAction(playback.state))"
        >
          <Pause
            v-if="primaryAction(playback.state) === 'pause'"
            class="size-4"
            aria-hidden="true"
          />
          <Play v-else class="size-4" aria-hidden="true" />
          {{ primaryAction(playback.state) === 'pause' ? 'Pausar' : 'Reproduzir' }}
        </Button>
        <Button
          variant="outline"
          size="sm"
          :disabled="music.spotifyBusy"
          @click="music.controlSpotify('next')"
        >
          <SkipForward class="size-4" aria-hidden="true" />
          Próxima
        </Button>
      </div>
      <div v-else-if="!playback.canControl" class="space-y-1">
        <Button variant="outline" size="sm" :busy="linking" @click="emit('connect', 'control')">
          Permitir controle de reprodução
        </Button>
        <p class="text-xs text-muted-foreground">
          Os botões de reproduzir e pausar só aparecem com essa permissão, pedida à parte. Exige
          Spotify Premium.
        </p>
      </div>
      <a
        v-else-if="playback.state !== 'playing' && playback.state !== 'paused'"
        href="https://open.spotify.com"
        target="_blank"
        rel="noopener noreferrer"
        class="inline-block text-sm underline underline-offset-4"
      >
        Abrir o Spotify em um aparelho (nova aba)
      </a>

      <p class="text-xs text-muted-foreground">Dados, capas e fotos: Spotify.</p>
    </template>
    <p v-if="music.spotifyError" role="alert" class="text-sm text-destructive">
      {{ music.spotifyError }}
    </p>
  </section>
</template>
