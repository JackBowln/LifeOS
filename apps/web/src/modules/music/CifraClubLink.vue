<script setup lang="ts">
import { cifraClubUrl } from '@/core/music/track'

/** Atalho de busca: título e artista só saem do app quando a pessoa toca. */
defineProps<{ title: string; artist: string }>()
</script>

<template>
  <a
    :href="cifraClubUrl(title, artist)"
    target="_blank"
    rel="noopener noreferrer"
    class="inline-flex min-h-6 items-center text-sm underline underline-offset-4 pointer-coarse:min-h-11"
  >
    Procurar no Cifra Club (nova aba)
  </a>
</template>
