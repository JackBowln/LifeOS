<script setup lang="ts">
/** Atribuição exigida pelo openrouteservice, com o texto dos termos dele (ADR-144). */
const link = 'underline underline-offset-4'
</script>

<template>
  <p class="text-xs text-muted-foreground">
    <a href="https://openrouteservice.org/" target="_blank" rel="noopener" :class="link"
      >© openrouteservice by HeiGIT</a
    >
    |
    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener" :class="link"
      >Data from OpenStreetMap</a
    >
  </p>
</template>
