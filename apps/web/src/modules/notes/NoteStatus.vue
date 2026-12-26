<script setup lang="ts">
/** Estado da gravação. No editor visual fica na barra presa no topo, sempre à vista (ADR-136). */
defineProps<{ text: string; attention: boolean }>()
</script>

<template>
  <p
    v-if="text"
    :role="attention ? 'alert' : undefined"
    class="px-1.5 pb-0.5 text-xs"
    :class="attention ? 'text-destructive' : 'text-muted-foreground'"
    data-testid="nota-estado"
  >
    {{ text }}
  </p>
</template>
