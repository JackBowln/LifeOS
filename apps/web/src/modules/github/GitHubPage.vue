<script setup lang="ts">
import { computed, onMounted, reactive, ref, useTemplateRef, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { CircleDot, GitPullRequest } from 'lucide-vue-next'
import { env } from '@/core/config/env'
import GitHubItems from '@/core/github/GitHubItems.vue'
import { useGitHubStore } from '@/core/github/github.store'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { formatDateTime } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { buttonVariants } from '@/shared/ui/button.variants'
import { fieldClass } from '@/shared/ui/field.variants'
import { emptyClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import RepositoriesSheet from './RepositoriesSheet.vue'

/** Issues e PRs abertos dos repositórios escolhidos (ADR-146). Só leitura, e só para quem conectou. */
const PAGE = 30
const KINDS = [
  { id: 'issue', title: 'Issues', icon: CircleDot, empty: 'Nenhuma issue aberta.' },
  { id: 'pull', title: 'PRs', icon: GitPullRequest, empty: 'Nenhum PR aberto.' },
] as const

const github = useGitHubStore()
const preferences = usePreferencesStore()
const sheet = useTemplateRef('sheet')
const repository = ref('')
const limits = reactive({ issue: PAGE, pull: PAGE })

const overview = computed(() => github.overview)
const readAt = computed(
  () =>
    github.readAt &&
    formatDateTime(github.readAt, preferences.prefs.timeZone || env.defaultTimeZone),
)
const lists = computed(() =>
  KINDS.map((kind) => ({
    ...kind,
    items: (overview.value?.items ?? []).filter(
      (item) =>
        item.kind === kind.id && (!repository.value || item.repository === repository.value),
    ),
  })),
)

watch(repository, () => Object.assign(limits, { issue: PAGE, pull: PAGE }))
// O filtro não pode apontar para um repositório que saiu da escolha.
watch(overview, (data) => {
  if (!data?.repositories.includes(repository.value)) repository.value = ''
})
onMounted(github.open)
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="GitHub"
      description="Issues e PRs abertos dos repositórios que você escolher. Só você vê, e nada é alterado no GitHub."
    >
      <template v-if="overview?.connected" #actions>
        <Button variant="outline" size="sm" :busy="github.loading" @click="github.load">
          Atualizar
        </Button>
        <Button variant="outline" size="sm" @click="sheet?.open()">Escolher repositórios</Button>
      </template>
    </PageHeader>

    <div v-if="github.error" class="flex flex-wrap items-center gap-2">
      <p role="alert" class="text-sm text-destructive">{{ github.error }}</p>
      <Button v-if="!overview" variant="outline" size="sm" @click="github.load">
        Tentar de novo
      </Button>
      <RouterLink to="/configuracoes?grupo=conexoes" class="text-sm underline underline-offset-4"
        >Ver conexão</RouterLink
      >
    </div>

    <Skeleton v-if="!overview && !github.error" label="Carregando issues e PRs…" />

    <section v-else-if="overview && !overview.connected" :class="[sectionClass, emptyClass]">
      <p>Nenhuma conta do GitHub conectada.</p>
      <RouterLink
        to="/configuracoes?grupo=conexoes"
        :class="buttonVariants({ variant: 'outline', size: 'sm' })"
        >Conectar em Configurações</RouterLink
      >
    </section>

    <section
      v-else-if="overview && overview.repositories.length === 0"
      :class="[sectionClass, emptyClass]"
    >
      <p>Nenhum repositório escolhido. Toque em Escolher repositórios para começar.</p>
    </section>

    <template v-else-if="overview">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div class="w-full space-y-1 sm:w-80">
          <label for="github-repositorio" class="text-sm font-medium">Repositório</label>
          <select id="github-repositorio" v-model="repository" :class="fieldClass">
            <option value="">Todos os escolhidos</option>
            <option v-for="name in overview.repositories" :key="name" :value="name">
              {{ name }}
            </option>
          </select>
        </div>
        <p role="status" class="text-xs text-muted-foreground">Lido em {{ readAt }}.</p>
      </div>
      <p v-if="overview.denied.length" class="text-sm wrap-anywhere">
        O GitHub não deixou ler: {{ overview.denied.join(', ') }}. O repositório pode ter sido
        apagado, ou a organização pode não ter aprovado o acesso.
      </p>
      <p v-if="overview.partial.length" class="text-sm wrap-anywhere">
        Há itens demais em {{ overview.partial.join(', ') }}: aparecem só os 300 que mudaram por
        último.
      </p>

      <section
        v-for="list in lists"
        :key="list.id"
        :aria-labelledby="`github-${list.id}`"
        :class="sectionClass"
        class="space-y-3"
      >
        <h2 :id="`github-${list.id}`" :class="sectionTitleClass">
          <component :is="list.icon" aria-hidden="true" />{{ list.title }} ({{ list.items.length }})
        </h2>
        <p v-if="list.items.length === 0" :class="emptyClass">{{ list.empty }}</p>
        <GitHubItems v-else :label="list.title" :items="list.items.slice(0, limits[list.id])" />
        <Button
          v-if="list.items.length > limits[list.id]"
          variant="outline"
          size="sm"
          :aria-label="`Mostrar mais: ${list.title}`"
          @click="limits[list.id] += PAGE"
        >
          Mostrar mais
        </Button>
      </section>
    </template>

    <RepositoriesSheet ref="sheet" @saved="github.load" />
  </div>
</template>
