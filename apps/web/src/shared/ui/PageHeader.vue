<script setup lang="ts">
defineProps<{ title: string; description?: string }>()
</script>

<template>
  <header class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div class="min-w-0 space-y-1.5">
      <h1
        class="text-[1.75rem] leading-tight font-bold tracking-tight text-foreground md:text-[2.125rem]"
      >
        {{ title }}
      </h1>
      <p v-if="description" class="max-w-prose text-sm text-muted-foreground">{{ description }}</p>
    </div>
    <div v-if="$slots.actions" class="flex shrink-0 flex-wrap items-center gap-2">
      <slot name="actions" />
    </div>
  </header>
</template>
