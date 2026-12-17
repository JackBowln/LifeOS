<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { buttonVariants } from '@/shared/ui/button.variants'
</script>

<template>
  <section class="space-y-3 rounded-lg border border-border bg-card p-6">
    <h1 class="text-xl font-semibold">Página não encontrada</h1>
    <p class="text-sm text-muted-foreground">O endereço pode estar errado ou ter sido movido.</p>
    <RouterLink to="/hoje" :class="buttonVariants({ size: 'sm' })">Ir para Hoje</RouterLink>
  </section>
</template>
