<script setup lang="ts">
import { computed, ref } from 'vue'
import { Music } from 'lucide-vue-next'

/** Capa ou foto de um serviço externo. Sem imagem, ou se ela não abrir, mostra um símbolo com nome. */
const props = defineProps<{ src: string | null; label: string; missingLabel: string }>()
const failed = ref<string | null>(null)
const shown = computed(() => (props.src === failed.value ? null : props.src))
</script>

<template>
  <!-- Os termos do Spotify pedem a imagem inteira, sem corte, com cantos de 4 px (ADR-090). -->
  <img
    v-if="shown"
    :src="shown"
    :alt="label"
    loading="lazy"
    decoding="async"
    referrerpolicy="no-referrer"
    class="shrink-0 rounded-[4px] object-contain"
    @error="failed = shown"
  />
  <div
    v-else
    role="img"
    :aria-label="missingLabel"
    class="flex shrink-0 items-center justify-center rounded-[4px] bg-muted text-muted-foreground"
  >
    <Music aria-hidden="true" class="size-2/5" />
  </div>
</template>
