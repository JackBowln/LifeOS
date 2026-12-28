<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { GITHUB_REPOSITORIES_MAX, type GitHubRepositories } from '@lifeos/contracts'
import { githubRepositories, saveGitHubRepositories } from '@/core/integrations/integrations.api'
import { useDraftSheet } from '@/core/ui/useSheet'
import FormSheet from '@/shared/ui/FormSheet.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** Escolhe quais repositórios aparecem (ADR-146). A lista vem do GitHub a cada abertura. */
const emit = defineEmits<{ saved: [] }>()

const found = shallowRef<GitHubRepositories | null>(null)
const chosen = ref<string[]>([])
const search = ref('')
const saving = ref(false)
const error = ref<string | null>(null)
let request = 0

const { open: isOpen, dirty, dismiss, show, offline } = useDraftSheet(() => [chosen.value])

/** Um escolhido que a conta não alcança mais continua na lista, para dar para tirar. */
const options = computed(() => {
  const available = found.value?.available ?? []
  const lost = (found.value?.selected ?? []).filter(
    (name) => !available.some((repository) => repository.name === name),
  )
  return [
    ...lost.map((name) => ({ name, note: 'não encontrado na conta' })),
    ...available.map((repository) => ({
      name: repository.name,
      note: repository.private ? 'privado' : 'público',
    })),
  ]
})
const shown = computed(() => {
  const text = search.value.trim().toLowerCase()
  return options.value.filter(({ name }) => name.toLowerCase().includes(text))
})
const full = computed(() => chosen.value.length >= GITHUB_REPOSITORIES_MAX)

async function open(): Promise<void> {
  const asked = ++request
  found.value = null
  chosen.value = []
  search.value = ''
  error.value = null
  show()
  try {
    const data = await githubRepositories()
    if (asked !== request || !isOpen.value) return
    found.value = data
    chosen.value = [...data.selected]
    // A escolha guardada é o ponto de partida: sem isto, fechar perguntaria se descarta.
    show()
  } catch (cause) {
    if (asked === request) error.value = (cause as Error).message
  }
}

async function submit(): Promise<void> {
  saving.value = true
  error.value = null
  try {
    await saveGitHubRepositories(chosen.value)
    isOpen.value = false
    emit('saved')
  } catch (cause) {
    error.value = (cause as Error).message
  } finally {
    saving.value = false
  }
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    title="Escolher repositórios"
    submit-label="Salvar escolha"
    :dirty="dirty"
    :busy="saving"
    :disabled="!found"
    :offline="offline"
    :error="error"
    @dismiss="dismiss"
    @submit="submit"
  >
    <Skeleton v-if="!found && !error" label="Carregando repositórios…" block-class="h-11" />
    <template v-else-if="found">
      <div class="space-y-1">
        <label for="github-busca" class="text-sm font-medium">Procurar repositório</label>
        <input
          id="github-busca"
          v-model="search"
          type="search"
          :class="fieldClass"
          @keydown.enter.prevent
        />
      </div>
      <p role="status" class="text-xs text-muted-foreground">
        {{ chosen.length }} de até {{ GITHUB_REPOSITORIES_MAX }} escolhidos.
      </p>
      <fieldset>
        <legend class="sr-only">Repositórios</legend>
        <label
          v-for="repository in shown"
          :key="repository.name"
          class="flex min-h-11 cursor-pointer items-center gap-3 py-1 text-sm wrap-anywhere"
        >
          <input
            v-model="chosen"
            type="checkbox"
            class="size-5 shrink-0 accent-primary"
            :value="repository.name"
            :disabled="full && !chosen.includes(repository.name)"
          />
          <span>
            {{ repository.name }}
            <span class="text-xs text-muted-foreground">({{ repository.note }})</span>
          </span>
        </label>
        <p v-if="shown.length === 0" class="text-sm text-muted-foreground">
          Nenhum repositório encontrado.
        </p>
      </fieldset>
      <p v-if="found.truncated" class="text-xs text-muted-foreground">
        A conta tem muitos repositórios: aparecem os que receberam código por último.
      </p>
      <p class="text-xs text-muted-foreground">
        Falta um repositório de uma organização? Um dono dela pode precisar aprovar o LifeOS no
        GitHub. Arquivados não aparecem.
      </p>
    </template>
  </FormSheet>
</template>
