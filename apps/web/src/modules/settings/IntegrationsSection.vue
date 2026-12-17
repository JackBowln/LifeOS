<script setup lang="ts">
import { INTEGRATIONS, type IntegrationEntry } from '@/core/integrations/status'

const STATE_LABEL: Record<IntegrationEntry['state'], string> = {
  disponivel: 'Disponível',
  'aguardando-configuracao': 'Aguardando configuração',
}
</script>

<template>
  <section
    aria-labelledby="integracoes"
    class="mt-8 space-y-4 rounded-lg border border-border bg-card p-5"
  >
    <h2 id="integracoes" class="text-base font-semibold">Integrações</h2>
    <p class="text-sm text-muted-foreground">
      Estado real nesta versão. Nada aqui está conectado a um serviço externo. O que não tem
      credencial ou implementação fica aguardando configuração.
    </p>
    <ul class="divide-y divide-border text-sm">
      <li v-for="entry in INTEGRATIONS" :key="entry.id" class="space-y-1 py-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-medium">{{ entry.label }}</span>
          <span
            class="rounded-sm px-2 text-xs"
            :class="
              entry.state === 'disponivel'
                ? 'bg-success/10 text-success'
                : 'bg-accent text-accent-foreground'
            "
            >{{ STATE_LABEL[entry.state] }}</span
          >
        </div>
        <p v-if="entry.requirement" class="text-xs text-muted-foreground">
          {{ entry.requirement }}
        </p>
      </li>
    </ul>
  </section>
</template>
