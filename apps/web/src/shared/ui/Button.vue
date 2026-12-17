<script setup lang="ts">
import { buttonVariants, type ButtonVariants } from './button.variants'

withDefaults(
  defineProps<{
    variant?: ButtonVariants['variant']
    size?: ButtonVariants['size']
    type?: 'button' | 'submit' | 'reset'
  }>(),
  { variant: 'default', size: 'md', type: 'button' },
)
</script>

<template>
  <button :type="type" :class="buttonVariants({ variant, size })">
    <slot />
  </button>
</template>
