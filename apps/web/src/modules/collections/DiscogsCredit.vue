<script setup lang="ts">
/** Aviso exigido pelos termos do Discogs, ao lado dos dados e com link para a página deles (ADR-114). */
defineProps<{ id: number }>()
</script>

<template>
  <a
    :href="`https://www.discogs.com/release/${id}`"
    target="_blank"
    rel="noopener noreferrer"
    lang="en"
    class="block w-fit text-xs font-normal text-muted-foreground underline underline-offset-4"
    >Data provided by Discogs.<span class="sr-only" lang="pt-BR"> (abre em outra aba)</span></a
  >
</template>
