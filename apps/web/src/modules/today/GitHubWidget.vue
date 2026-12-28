<script setup lang="ts">
import { computed, onMounted } from 'vue'
import GitHubItems from '@/core/github/GitHubItems.vue'
import { useGitHubStore } from '@/core/github/github.store'
import Skeleton from '@/shared/ui/Skeleton.vue'

/** Os itens que mudaram por último. Conectar e escolher repositórios fica na página GitHub. */
const github = useGitHubStore()
onMounted(github.open)
const latest = computed(() => github.overview?.items.slice(0, 5) ?? [])
</script>

<template>
  <p v-if="github.error" role="alert" class="text-sm text-destructive">{{ github.error }}</p>
  <Skeleton v-else-if="!github.overview" label="Carregando GitHub…" block-class="h-5" />
  <p v-else-if="!github.overview.connected" class="text-sm text-muted-foreground">
    GitHub não conectado. Conecte em Configurações para ver issues e PRs.
  </p>
  <p v-else-if="github.overview.repositories.length === 0" class="text-sm text-muted-foreground">
    Nenhum repositório escolhido. Abra GitHub para escolher.
  </p>
  <p v-else-if="latest.length === 0" class="text-sm text-muted-foreground">
    Nenhuma issue nem PR aberto para mostrar.
  </p>
  <GitHubItems v-else label="Issues e PRs recentes" :items="latest" />
</template>
