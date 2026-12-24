<script setup lang="ts">
/** Blocos no lugar do conteúdo que ainda vai chegar. Sem `label`, é só decorativo. */
withDefaults(defineProps<{ label?: string; count?: number; blockClass?: string }>(), {
  label: undefined,
  count: 3,
  blockClass: 'h-16',
})
</script>

<template>
  <div class="grid gap-2" :role="label ? 'status' : undefined" data-testid="skeleton">
    <span v-if="label" class="sr-only">{{ label }}</span>
    <div
      v-for="n in count"
      :key="n"
      aria-hidden="true"
      class="animate-pulse rounded-2xl bg-border motion-reduce:animate-none"
      :class="blockClass"
    />
  </div>
</template>
