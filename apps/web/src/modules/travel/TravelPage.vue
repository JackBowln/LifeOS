<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { Plus, Trash2 } from 'lucide-vue-next'
import type { Trip } from '@lifeos/contracts'
import { env } from '@/core/config/env'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { periodText } from '@/core/schedule/schedule.logic'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { tripsByTime, whenText } from '@/core/travel/travel.logic'
import { useTravelStore } from '@/core/travel/travel.store'
import { todayIn } from '@/core/work/work.logic'
import { useRecordLink } from '@/core/ui/useRecordLink'
import { useToastStore } from '@/core/ui/toast.store'
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import Button from '@/shared/ui/Button.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import TripPlan from './TripPlan.vue'
import TripSheet from './TripSheet.vue'

/** Viagens do espaço ativo (ADR-127): datas, destino, orçamento e roteiro por dia. */
const spaces = useSpacesStore()
const toast = useToastStore()
const store = useTravelStore()
const preferences = usePreferencesStore()
const today = computed(() => todayIn(preferences.prefs.timeZone || env.defaultTimeZone))
const canWrite = computed(() => ['owner', 'editor'].includes(spaces.activeSpace?.role ?? ''))

const VIEW_LABEL = { next: 'Próximas', past: 'Passadas', deleted: 'Lixeira' } as const
type View = keyof typeof VIEW_LABEL
const view = ref<View>('next')
const openId = ref<string | null>(null)
const visible = computed(() =>
  view.value === 'deleted'
    ? store.trips.filter((trip) => trip.state === 'deleted')
    : tripsByTime(store.trips, today.value)[view.value],
)

const sheet = useTemplateRef('sheet')
const problem = ref<string | null>(null)

// As viagens são do espaço ativo: trocar de espaço fecha o que estava aberto.
watch(
  () => spaces.activeSpace?.id ?? null,
  (id) => {
    openId.value = null
    problem.value = null
    if (id) store.start(id)
    else store.stop()
  },
  { immediate: true },
)

/** Vindo de um vínculo (ADR-141): abre o roteiro da viagem. */
useRecordLink(
  'viagem',
  () => store.loaded,
  async (id) => {
    problem.value = null
    const trip = store.trips.find((entry) => entry.id === id && entry.state === 'active')
    if (!trip) {
      problem.value = 'Essa viagem não está mais neste espaço.'
      return
    }
    view.value = tripsByTime([trip], today.value).past.length ? 'past' : 'next'
    openId.value = id
    // Um quadro depois: ao trocar de tela, o roteador ainda vai rolar para o topo.
    await nextTick()
    await new Promise(requestAnimationFrame)
    const title = document.getElementById(`viagem-${id}`)
    title?.scrollIntoView({ block: 'center' })
    title?.focus({ preventScroll: true })
  },
)

async function setState(trip: Trip, state: 'active' | 'deleted'): Promise<void> {
  problem.value = null
  if (state === 'deleted') {
    await toast.removeWithUndo(trip, {
      store,
      list: () => store.trips,
      remove: () => store.setState('trips', trip, 'deleted'),
      restore: (latest) => store.setState('trips', latest, 'active'),
      removed: `${trip.title}: na lixeira.`,
      restored: `${trip.title}: restaurada.`,
    })
  } else {
    if (await store.setState('trips', trip, state))
      toast.show({ text: `${trip.title}: restaurada.` })
    else problem.value = store.actionError
  }
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Viagens"
      description="Datas, locais, roteiro por dia e orçamento. Quem participa do espaço ativo vê as viagens dele."
    >
      <template v-if="canWrite" #actions>
        <Button size="sm" :disabled="!store.loaded" @click="sheet?.open()">
          <Plus class="size-4" aria-hidden="true" />Nova viagem
        </Button>
      </template>
    </PageHeader>
    <p v-if="spaces.activeSpace && !canWrite" class="text-sm text-muted-foreground">
      Seu papel neste espaço é de leitor: você vê as viagens, mas não altera.
    </p>
    <p v-if="store.error" role="alert" class="text-sm text-destructive">{{ store.error }}</p>

    <section aria-labelledby="viagens-lista" :class="sectionClass" class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="viagens-lista" :class="sectionTitleClass">
          {{ VIEW_LABEL[view] }} ({{ visible.length }})
        </h2>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Mostrar">
          <Button
            v-for="option in Object.keys(VIEW_LABEL) as View[]"
            :key="option"
            :variant="view === option ? 'default' : 'ghost'"
            size="sm"
            :aria-pressed="view === option"
            @click="view = option"
          >
            {{ VIEW_LABEL[option] }}
          </Button>
        </div>
      </div>
      <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
      <Skeleton v-if="!store.loaded && !store.error" label="Carregando viagens…" />
      <p v-else-if="visible.length === 0" :class="emptyClass">
        {{
          view !== 'next'
            ? 'Nada por aqui.'
            : canWrite
              ? 'Nenhuma viagem planejada. Toque em Nova viagem para criar a primeira.'
              : 'Nenhuma viagem planejada.'
        }}
      </p>
      <ul v-else aria-label="Viagens" :class="ruledListClass">
        <li v-for="trip in visible" :key="trip.id" class="space-y-3 py-4">
          <div class="space-y-1">
            <h3 :id="`viagem-${trip.id}`" tabindex="-1" class="font-medium wrap-anywhere">
              {{ trip.title }}
            </h3>
            <p class="text-sm text-muted-foreground wrap-anywhere">
              <template v-if="trip.destination">{{ trip.destination }} · </template
              >{{ periodText(trip) }} · {{ whenText(trip, today) }}
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <template v-if="view !== 'deleted'">
              <Button
                variant="outline"
                size="sm"
                :aria-expanded="openId === trip.id"
                :aria-label="`Roteiro de ${trip.title}`"
                @click="openId = openId === trip.id ? null : trip.id"
              >
                {{ openId === trip.id ? 'Fechar roteiro' : 'Roteiro' }}
              </Button>
              <template v-if="canWrite">
                <Button
                  variant="ghost"
                  size="sm"
                  :aria-label="`Editar viagem ${trip.title}`"
                  :disabled="store.isBusy"
                  @click="sheet?.open(trip)"
                >
                  Editar
                </Button>
                <ActionMenu
                  :label="`Mais ações de ${trip.title}`"
                  :disabled="store.isBusy"
                  :items="[
                    {
                      label: 'Enviar para a lixeira',
                      icon: Trash2,
                      run: () => setState(trip, 'deleted'),
                    },
                  ]"
                />
              </template>
            </template>
            <Button
              v-else-if="canWrite"
              variant="outline"
              size="sm"
              :aria-label="`Restaurar viagem ${trip.title}`"
              :disabled="store.isBusy"
              @click="setState(trip, 'active')"
            >
              Restaurar
            </Button>
          </div>
          <TripPlan
            v-if="openId === trip.id && view !== 'deleted'"
            :trip="trip"
            :can-write="canWrite"
          />
        </li>
      </ul>
    </section>

    <TripSheet ref="sheet" />
  </div>
</template>
