<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { Guitar } from 'lucide-vue-next'
import type { SpotifyTrack } from '@lifeos/contracts'
import { trackRoute } from '@/core/music/track'

/** Abre a página de tocar da faixa (ADR-155). Não aparece quando o Spotify não identifica a faixa. */
const props = defineProps<{ track: SpotifyTrack }>()
const to = computed(() => trackRoute(props.track))
</script>

<template>
  <RouterLink
    v-if="to"
    :to="to"
    class="inline-flex min-h-6 items-center gap-1.5 underline underline-offset-4 pointer-coarse:min-h-11"
  >
    <Guitar class="size-4 shrink-0" aria-hidden="true" />Tocar no violão<span class="sr-only"
      >: {{ track.name }}</span
    >
  </RouterLink>
</template>
