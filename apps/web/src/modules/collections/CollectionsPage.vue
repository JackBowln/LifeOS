<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Camera, ChevronLeft, HardDrive, Plus } from 'lucide-vue-next'
import { byUpdatedDesc, UNFILED_VIEW } from '@/core/organization/organization.logic'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { useOrganizationData } from '@/core/organization/useOrganizationData'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useCreateLink } from '@/core/ui/useRecordLink'
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import CollectionList from './CollectionList.vue'
import CollectionSheet from './CollectionSheet.vue'
import CollectionView from './CollectionView.vue'
import PhotoCapture from './PhotoCapture.vue'
import StoragePanel from './StoragePanel.vue'
import UnfiledItems from './UnfiledItems.vue'

/**
 * Coleções com schema (ADR-041). A tela abre pela lista; a coleção aberta vive no endereço
 * (`?colecao=<id>`), para o voltar do aparelho fechá-la, e criar ou editar acontece em folha
 * (ADR-138).
 */
useOrganizationData()
const organization = useOrganizationStore()
const spaces = useSpacesStore()
const route = useRoute()
const router = useRouter()
// Leitor (viewer) vê coleções e itens, mas não cria, edita, move, importa nem envia à lixeira (ADR-073).
const canEdit = computed(() => spaces.activeSpace?.role !== 'viewer')
// currentWorkspaceId() não é reativo: depender de workspaceReady faz o computed recalcular ao conectar.
const workspaceId = computed(() =>
  organization.workspaceReady ? (organization.currentWorkspaceId() ?? '') : '',
)
const collections = computed(() =>
  byUpdatedDesc(organization.collections.filter((collection) => collection.state === 'active')),
)

const openId = computed(() =>
  typeof route.query.colecao === 'string' ? route.query.colecao : null,
)
const opened = computed(() => collections.value.find((entry) => entry.id === openId.value) ?? null)
/** Os itens que o store assina já são os da coleção do endereço. */
const inSync = computed(() => organization.selectedCollectionId === openId.value)
// Trocar de espaço limpa a escolha do store: por isso ela também é observada.
watch(
  [openId, () => organization.workspaceReady, () => organization.selectedCollectionId],
  ([id, ready]) => {
    if (ready && !inSync.value) organization.selectCollection(id)
  },
  { immediate: true },
)
onBeforeUnmount(() => organization.selectCollection(null))

// Abrir começa do topo, com o foco no título; voltar devolve o foco ao cartão.
watch(openId, async (id, previous) => {
  await nextTick()
  if (id) window.scrollTo({ top: 0 })
  document
    .getElementById(id ? 'colecao-titulo' : `colecao-${previous}`)
    ?.focus({ preventScroll: true })
})

/** Volta à entrada anterior quando ela é a lista, para a rolagem voltar junto. */
function close(): void {
  if (window.history.state?.back === route.path) router.back()
  else void router.replace({ query: {} })
}

const collectionSheet = useTemplateRef<InstanceType<typeof CollectionSheet>>('collectionSheet')
const capture = useTemplateRef<InstanceType<typeof PhotoCapture>>('capture')
const showStorage = ref(false)
const view = ref('tabela')

// "Cadastrar por foto" (botão +, busca e Hoje) chega com ?foto=1.
useCreateLink(
  () => organization.workspaceReady && capture.value !== null,
  () => {
    capture.value?.open()
    // A própria folha põe o foco no campo da foto.
    return null
  },
  'foto',
)
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Coleções"
      :description="
        openId
          ? undefined
          : 'Inventários com campos próprios: LPs, livros, equipamentos e o que mais você quiser guardar.'
      "
    >
      <template v-if="!openId" #actions>
        <template v-if="canEdit">
          <Button
            variant="outline"
            size="sm"
            aria-label="Cadastrar por foto"
            :disabled="!organization.workspaceReady"
            @click="capture?.open()"
          >
            <Camera class="size-4" aria-hidden="true" /><span class="max-sm:hidden"
              >Cadastrar por foto</span
            ><span class="sm:hidden">Por foto</span>
          </Button>
          <Button
            size="sm"
            :disabled="!organization.workspaceReady"
            @click="collectionSheet?.open()"
          >
            <Plus class="size-4" aria-hidden="true" />Nova coleção
          </Button>
        </template>
        <ActionMenu
          label="Mais ações de Coleções"
          :items="[
            {
              label: 'Armazenamento de arquivos',
              icon: HardDrive,
              run: () => (showStorage = true),
            },
          ]"
        />
      </template>
    </PageHeader>

    <p v-if="!canEdit" role="status" class="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
      Você lê este espaço: pode ver coleções e itens. Criar, editar, mover, importar e enviar à
      lixeira fica com quem edita.
    </p>

    <CollectionList v-if="!openId" :collections="collections" :can-edit="canEdit" />
    <div v-else class="space-y-3">
      <Button variant="ghost" size="sm" class="-ml-3" @click="close">
        <ChevronLeft class="size-4" aria-hidden="true" />Todas as coleções
      </Button>
      <p v-if="organization.error" role="alert" class="text-sm text-destructive">
        {{ organization.error }}
      </p>
      <template v-if="inSync">
        <UnfiledItems v-if="openId === UNFILED_VIEW" :can-edit="canEdit" />
        <CollectionView
          v-else-if="opened"
          :key="opened.id"
          v-model:view="view"
          :collection="opened"
          :collections="collections"
          :workspace-id="workspaceId"
          :can-edit="canEdit"
          @capture="capture?.open()"
          @add-field="collectionSheet?.open(opened)"
        />
        <p v-else-if="organization.loaded.collections" role="alert" class="text-sm">
          Essa coleção não está mais neste espaço.
        </p>
        <Skeleton v-else-if="!organization.error" label="Carregando coleções…" />
      </template>
    </div>

    <template v-if="canEdit">
      <CollectionSheet ref="collectionSheet" />
      <PhotoCapture
        ref="capture"
        :collections="collections"
        :collection="opened"
        :workspace-id="workspaceId"
      />
    </template>
    <FormSheet :open="showStorage" title="Armazenamento de arquivos" @dismiss="showStorage = false">
      <StoragePanel v-if="workspaceId" :workspace-id="workspaceId" :can-edit="canEdit" />
    </FormSheet>
  </div>
</template>
