<script setup lang="ts">
import type { Component } from 'vue'

/** Ícone de um módulo sobre a cor dele. Decorativo: o nome fica sempre ao lado ou no link. */
export type ModuleHue = 'teal' | 'indigo' | 'amber' | 'rose' | 'sky' | 'violet'

withDefaults(defineProps<{ icon: Component; hue: ModuleHue; size?: 'sm' | 'lg' }>(), {
  size: 'sm',
})

const HUE_CLASS: Record<ModuleHue, string> = {
  teal: 'bg-hue-teal',
  indigo: 'bg-hue-indigo',
  amber: 'bg-hue-amber',
  rose: 'bg-hue-rose',
  sky: 'bg-hue-sky',
  violet: 'bg-hue-violet',
}
</script>

<template>
  <span
    class="grid shrink-0 place-items-center text-card"
    :class="[HUE_CLASS[hue], size === 'lg' ? 'size-11 rounded-xl' : 'size-7 rounded-sm']"
    aria-hidden="true"
  >
    <component :is="icon" :class="size === 'lg' ? 'size-6' : 'size-4'" />
  </span>
</template>
