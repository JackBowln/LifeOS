<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { getModule } from '@/modules/registry'
import PageHeader from '@/shared/ui/PageHeader.vue'
import ModuleIcon from '@/shared/ui/ModuleIcon.vue'
import { buttonVariants } from '@/shared/ui/button.variants'
import { sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

const props = defineProps<{ moduleId: string }>()

const module = computed(() => getModule(props.moduleId))
</script>

<template>
  <div v-if="module" class="space-y-6">
    <PageHeader :title="module.label" :description="module.description" />

    <section aria-labelledby="planned-title" :class="sectionClass">
      <div class="flex items-start gap-4">
        <ModuleIcon :icon="module.icon" :hue="module.hue" size="lg" />
        <div class="space-y-2">
          <h2 id="planned-title" :class="sectionTitleClass">Ainda não disponível</h2>
          <p class="text-sm text-muted-foreground">
            Este módulo está previsto para a <strong>Fase {{ module.phase }}</strong> do roteiro.
            Nenhum dado de exemplo é mostrado no lugar dele.
          </p>
          <p class="text-sm text-muted-foreground">
            Acompanhe o andamento em <code class="font-mono text-xs">docs/ROADMAP.md</code>.
          </p>
          <RouterLink
            to="/hoje"
            :class="buttonVariants({ variant: 'outline', size: 'sm' }) + ' mt-2'"
          >
            Voltar para Hoje
          </RouterLink>
        </div>
      </div>
    </section>
  </div>

  <div v-else class="rounded-lg bg-muted p-6">
    <h1 class="text-lg font-semibold">Módulo não encontrado</h1>
    <p class="mt-2 text-sm text-muted-foreground">Verifique o endereço ou volte ao início.</p>
  </div>
</template>
