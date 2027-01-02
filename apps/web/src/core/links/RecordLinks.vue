<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { LinkEnd } from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { useMindMapsStore } from '@/core/mindmaps/mindmaps.store'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useTravelStore } from '@/core/travel/travel.store'
import { useWorkStore } from '@/core/work/work.store'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { ruledListClass } from '@/shared/ui/section.variants'
import {
  LINK_KIND_LABEL,
  linkCandidates,
  linkTargets,
  linkedTargets,
  otherEnds,
  type LinkTarget,
} from './links.logic'
import { useLinksStore } from './links.store'

/**
 * Vínculos de um registro com os de outros módulos do espaço (ADR-141) e com documentos da própria pessoa
 * (ADR-178). Grava na hora.
 */
const props = defineProps<{ record: LinkEnd; title: string; canEdit: boolean }>()

const auth = useAuthStore()
const spaces = useSpacesStore()
const store = useLinksStore()
const work = useWorkStore()
const organization = useOrganizationStore()
const travel = useTravelStore()
const mindmaps = useMindMapsStore()

const MAX_SHOWN = 8
const uid = useId()
const open = ref(false)
const query = ref('')
const feedback = ref('')
const actionError = ref<string | null>(null)

const spaceId = computed(() => spaces.activeSpace?.id ?? null)
const ownerId = computed(() => auth.user?.uid ?? null)
watch([spaceId, ownerId], ([id, owner]) => (id && owner ? store.start(id, owner) : store.stop()), {
  immediate: true,
})
// Os registros dos outros módulos só são lidos quando a seção é aberta.
watch([spaceId, ownerId, open], ([id, owner, isOpen]) => {
  if (!id || !owner || !isOpen) return
  organization.startPersonal(owner)
  work.start(id)
  organization.startWorkspace(id)
  organization.loadSpaceItems()
  travel.start(id)
  mindmaps.start(id)
})

const loadError = computed(
  () => store.error ?? work.error ?? organization.error ?? travel.error ?? mindmaps.error,
)
const ready = computed(
  () =>
    store.loaded &&
    work.ready &&
    organization.loaded.notes &&
    organization.loaded.collections &&
    organization.loaded.spaceItems &&
    organization.loaded.documents &&
    travel.loaded &&
    mindmaps.loaded,
)
const targets = computed(() =>
  open.value
    ? linkTargets({
        tasks: work.tasks,
        projects: work.projects,
        notes: organization.notes,
        items: organization.spaceItems,
        collections: organization.collections,
        trips: travel.trips,
        mindMaps: mindmaps.maps,
        documents: organization.documents,
      })
    : [],
)
const ends = computed(() =>
  otherEnds(props.record, [
    ...store.links,
    ...store.documentLinks.filter((link) => link.workspaceId === spaceId.value),
  ]),
)
/** Só documento tem vínculo em mais de um espaço. Dos espaços de que a pessoa saiu, não há o que abrir. */
const elsewhere = computed(
  () =>
    otherEnds(
      props.record,
      store.documentLinks.filter(
        (link) =>
          link.workspaceId !== spaceId.value &&
          spaces.spaces.some((space) => space.id === link.workspaceId),
      ),
    ).length,
)
const linked = computed(() => linkedTargets(ends.value, targets.value))
const hidden = computed(() => ends.value.length - linked.value.length)
const candidates = computed(() =>
  linkCandidates(props.record, ends.value, targets.value, query.value),
)

async function run(action: Promise<boolean>, done: string): Promise<boolean> {
  feedback.value = ''
  const ok = await action
  if (ok) feedback.value = done
  actionError.value = ok ? null : store.actionError
  return ok
}

async function link(target: LinkTarget): Promise<void> {
  if (await run(store.link(props.record, target), `Vinculado a ${target.title}.`)) query.value = ''
}
</script>

<template>
  <details class="text-sm" @toggle="open = ($event.target as HTMLDetailsElement).open">
    <summary class="cursor-pointer py-1 font-medium">
      Vínculos<template v-if="store.loaded"> ({{ ends.length }})</template>
    </summary>
    <div v-if="open" class="mt-2 space-y-3">
      <p v-if="loadError" role="alert" class="text-destructive">{{ loadError }}</p>
      <Skeleton v-else-if="!ready" label="Carregando vínculos…" :count="1" />
      <template v-else>
        <p v-if="ends.length === 0" class="text-muted-foreground">
          Nenhum ainda.{{
            canEdit ? ' O vínculo aparece nos dois registros e é salvo na hora.' : ''
          }}
        </p>
        <ul v-if="linked.length" :class="ruledListClass" :aria-label="`Vinculados a ${title}`">
          <li
            v-for="target in linked"
            :key="`${target.kind}-${target.id}`"
            class="flex flex-wrap items-center justify-between gap-2 py-2"
          >
            <span class="min-w-0 wrap-anywhere">
              <RouterLink :to="target.to" class="underline underline-offset-2">{{
                target.title
              }}</RouterLink>
              ({{ LINK_KIND_LABEL[target.kind] }})
            </span>
            <Button
              v-if="canEdit"
              variant="ghost"
              size="sm"
              :aria-label="`Desfazer vínculo com ${target.title}`"
              :disabled="store.isBusy"
              @click="run(store.unlink(record, target), `Vínculo com ${target.title} desfeito.`)"
              >Desfazer</Button
            >
          </li>
        </ul>
        <p v-if="hidden > 0" class="text-xs text-muted-foreground">
          {{ hidden === 1 ? '1 registro vinculado está' : `${hidden} registros vinculados estão` }}
          na lixeira. Ao restaurar, o vínculo volta.
        </p>
        <p v-if="elsewhere > 0" class="text-xs text-muted-foreground">
          Há {{ elsewhere === 1 ? '1 vínculo' : `${elsewhere} vínculos` }} em outro espaço. Troque
          de espaço para abrir.
        </p>
        <template v-if="canEdit">
          <div class="space-y-1">
            <label :for="`${uid}-busca`" class="font-medium">Vincular a</label>
            <input
              :id="`${uid}-busca`"
              v-model="query"
              type="search"
              autocomplete="off"
              placeholder="Busque em outros módulos"
              :class="fieldClass"
              @keydown.enter.prevent
            />
          </div>
          <ul v-if="candidates.length" :class="ruledListClass" aria-label="Registros para vincular">
            <li
              v-for="target in candidates.slice(0, MAX_SHOWN)"
              :key="`${target.kind}-${target.id}`"
              class="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <span class="min-w-0 wrap-anywhere"
                >{{ target.title }} ({{ LINK_KIND_LABEL[target.kind] }})</span
              >
              <Button
                variant="outline"
                size="sm"
                :aria-label="`Vincular a ${target.title}`"
                :disabled="store.isBusy"
                @click="link(target)"
                >Vincular</Button
              >
            </li>
          </ul>
          <p
            v-if="query.trim() && candidates.length === 0"
            role="status"
            class="text-muted-foreground"
          >
            Nenhum outro registro encontrado.
          </p>
          <p v-else-if="candidates.length > MAX_SHOWN" class="text-xs text-muted-foreground">
            Mostrando {{ MAX_SHOWN }} de {{ candidates.length }}. Refine a busca para achar os
            outros.
          </p>
        </template>
        <p v-if="actionError" role="alert" class="text-destructive">
          {{ actionError }}
        </p>
      </template>
      <p role="status" class="text-success empty:hidden">{{ feedback }}</p>
    </div>
  </details>
</template>
