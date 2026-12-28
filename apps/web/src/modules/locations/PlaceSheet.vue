<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue'
import { PLACE_ADDRESS_MAX, PLACE_NAME_MAX, type Place, type PlaceMatch } from '@lifeos/contracts'
import { searchPlaces } from '@/core/integrations/integrations.api'
import RouteCredit from '@/core/maps/RouteCredit.vue'
import { usePlacesStore } from '@/core/maps/places.store'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** Cria ou edita um local (ADR-144). O endereço vem sempre de um resultado que a pessoa escolheu. */
const spaces = useSpacesStore()
const store = usePlacesStore()
const toast = useToastStore()

const editing = shallowRef<Place | null>(null)
const name = ref('')
const query = ref('')
const matches = shallowRef<PlaceMatch[] | null>(null)
const chosen = shallowRef<PlaceMatch | null>(null)
const searching = ref(false)
const error = ref<string | null>(null)
let search = 0

const {
  open: isOpen,
  dirty,
  dismiss,
  show,
  offline,
} = useDraftSheet(() => [name.value, query.value, chosen.value])
// O rascunho é do espaço em que foi aberto: trocar de espaço não pode gravá-lo no novo.
watch(
  () => spaces.activeSpace?.id,
  () => (isOpen.value = false),
)

function forgetSearch(): void {
  search += 1
  searching.value = false
  matches.value = null
}

function open(place: Place | null = null): void {
  if (isOpen.value) return
  forgetSearch()
  editing.value = place
  name.value = place?.name ?? ''
  query.value = place?.address ?? ''
  chosen.value = place && { address: place.address, lat: place.lat, lng: place.lng }
  error.value = null
  show()
}

/** Mudou o texto: o ponto escolhido antes já não é o deste endereço. */
function onType(): void {
  forgetSearch()
  chosen.value = null
}

async function find(): Promise<void> {
  error.value = null
  if (query.value.trim().length < 3) {
    error.value = 'Escreva pelo menos 3 letras do endereço.'
    return
  }
  forgetSearch()
  chosen.value = null
  const mine = search
  searching.value = true
  try {
    const found = await searchPlaces(query.value)
    if (mine === search) matches.value = found
  } catch (cause) {
    if (mine === search) error.value = (cause as Error).message
  } finally {
    if (mine === search) searching.value = false
  }
}

async function submit(): Promise<void> {
  error.value = null
  if (!chosen.value) {
    error.value = 'Procure o endereço e escolha um dos resultados.'
    return
  }
  // O registro pode ter mudado em outro aparelho: vale a versão mais recente.
  const current = store.places.find(({ id }) => id === editing.value?.id) ?? editing.value
  if (!(await store.save(current, { name: name.value, ...chosen.value }))) {
    error.value = store.actionError
    return
  }
  isOpen.value = false
  toast.show({ text: current ? 'Local salvo.' : 'Local criado.' })
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    :title="editing ? 'Editar local' : 'Novo local'"
    :submit-label="editing ? 'Salvar local' : 'Criar local'"
    :dirty="dirty"
    :busy="store.isBusy"
    :offline="offline"
    :error="error"
    @dismiss="dismiss"
    @submit="submit"
  >
    <div class="space-y-1">
      <label for="local-nome" class="text-sm font-medium">Nome do local</label>
      <input
        id="local-nome"
        v-model="name"
        type="text"
        :maxlength="PLACE_NAME_MAX"
        placeholder="Ex.: casa, escola, trabalho"
        :class="fieldClass"
      />
    </div>
    <div class="space-y-1">
      <label for="local-endereco" class="text-sm font-medium">Endereço</label>
      <div class="flex gap-2">
        <input
          id="local-endereco"
          v-model="query"
          type="text"
          :maxlength="PLACE_ADDRESS_MAX"
          aria-describedby="local-endereco-ajuda"
          :class="fieldClass"
          @input="onType"
          @keydown.enter.prevent="find"
        />
        <Button variant="outline" :busy="searching" @click="find">Procurar</Button>
      </div>
      <p id="local-endereco-ajuda" class="text-xs text-muted-foreground">
        O texto do endereço é enviado ao openrouteservice, sem o nome do local nem a sua conta.
      </p>
    </div>
    <div role="status">
      <p v-if="matches?.length === 0" class="text-sm">
        Nenhum endereço encontrado. Tente com a rua e a cidade.
      </p>
    </div>
    <fieldset v-if="matches?.length" class="space-y-1">
      <legend class="text-sm font-medium">Qual é o endereço?</legend>
      <label
        v-for="(match, index) in matches"
        :key="index"
        class="flex min-h-11 items-center gap-3 text-sm wrap-anywhere"
      >
        <input v-model="chosen" type="radio" name="local-resultado" :value="match" />
        {{ match.address }}
      </label>
    </fieldset>
    <RouteCredit v-if="matches?.length" />
  </FormSheet>
</template>
