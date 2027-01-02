<script setup lang="ts">
import { computed, nextTick, onUnmounted, reactive, ref } from 'vue'
import {
  CASA_LOCATIONS,
  CASA_MAX_ITEMS,
  CASA_MAX_QTY,
  CASA_UNITS,
  type CasaLocation,
  type CasaProduct,
  type CasaUnit,
} from '@lifeos/contracts'
import { useCasaStore } from '@/core/casa/casa.store'
import {
  LOCATION_LABEL,
  expiryWarning,
  fieldsOf,
  UNIT_LABEL,
  findProduct,
  parseQty,
  parseStockText,
  qtyText,
  roundQty,
  type ProductFields,
  type SpokenItem,
} from '@/core/casa/casa.stock'
import { dictationSupported, startDictation, type Dictation } from '@/core/speech/dictation'
import { todayIn } from '@/core/work/work.logic'
import { dateText } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'
import CasaStockReview from './CasaStockReview.vue'

const props = defineProps<{ uid: string; locale: string; timeZone: string; canEdit: boolean }>()

const casa = useCasaStore()
const busy = ref(false)
const message = ref('')
const problem = ref('')

// ---------- Produtos ----------

const editing = ref<CasaProduct | null>(null)
const form = reactive({
  name: '',
  qty: '',
  unit: 'un' as CasaUnit,
  minQty: '',
  location: 'pantry' as CasaLocation,
  expiryDate: '',
  category: '',
  brand: '',
  personId: '',
})
/** Os campos opcionais ficam recolhidos até alguém querer, ou até o produto editado ter algum. */
const showMore = ref(false)
const categories = computed(() =>
  [...new Set((casa.products ?? []).flatMap((product) => product.category ?? []))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR'),
  ),
)
const people = computed(() =>
  casa.people.filter((person) => person.active || person.id === form.personId),
)

const warnings = computed(() => {
  const today = todayIn(props.timeZone)
  return new Map(
    (casa.products ?? []).flatMap((product) => {
      const text = product.active ? expiryWarning(product, today) : null
      return text ? [[product.id, text] as const] : []
    }),
  )
})
const useSoon = computed(() =>
  (casa.products ?? [])
    .filter((product) => warnings.value.has(product.id))
    .sort((a, b) => (a.expiryDate ?? '').localeCompare(b.expiryDate ?? '')),
)

/** Marca, categoria, dono e validade, só o que houver. */
function detailsOf(product: CasaProduct): string {
  const person = casa.people.find((entry) => entry.id === product.personId)
  return [
    product.brand,
    product.category,
    person && `de ${person.name}`,
    product.expiryDate && `validade ${dateText(product.expiryDate)}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

const byLocation = computed(() =>
  CASA_LOCATIONS.map((location) => ({
    location,
    products: (casa.products ?? [])
      .filter((product) => product.active && product.location === location)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
  })).filter((group) => group.products.length > 0),
)
const archived = computed(() =>
  (casa.products ?? [])
    .filter((product) => !product.active)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
)

const isLow = (product: CasaProduct): boolean =>
  product.minQty !== null && product.qty < product.minQty

function reset(): void {
  editing.value = null
  problem.value = ''
  form.name = ''
  form.qty = ''
  form.minQty = ''
  form.expiryDate = form.category = form.brand = form.personId = ''
}

function edit(product: CasaProduct): void {
  editing.value = product
  problem.value = ''
  message.value = ''
  form.name = product.name
  form.qty = qtyText(product.qty)
  form.unit = product.unit
  form.minQty = product.minQty === null ? '' : qtyText(product.minQty)
  form.location = product.location
  form.expiryDate = product.expiryDate ?? ''
  form.category = product.category ?? ''
  form.brand = product.brand ?? ''
  form.personId = product.personId ?? ''
  if (form.expiryDate || form.category || form.brand || form.personId) showMore.value = true
  document.getElementById('casa-produto-nome')?.focus()
}

async function write(
  current: CasaProduct | null,
  fields: ProductFields,
  success: string,
): Promise<boolean> {
  if (busy.value) return false
  busy.value = true
  problem.value = ''
  message.value = ''
  try {
    await casa.saveProducts([{ current, fields }], props.uid)
    message.value = success
    return true
  } catch {
    problem.value =
      'Não foi possível salvar. O produto pode ter mudado em outro aparelho: confira e tente de novo.'
    return false
  } finally {
    busy.value = false
  }
}

async function save(): Promise<void> {
  const name = form.name.trim()
  const qty = parseQty(form.qty)
  const minQty = form.minQty.trim() === '' ? null : parseQty(form.minQty)
  const same = findProduct(casa.products ?? [], name)
  problem.value = ''
  if (!name) problem.value = 'Informe o nome do produto.'
  else if (qty === null) problem.value = 'Informe a quantidade, como 2 ou 1,5.'
  else if (form.minQty.trim() !== '' && minQty === null) problem.value = 'Mínimo inválido.'
  else if (same && same.id !== editing.value?.id)
    problem.value = same.active
      ? `${same.name} já está cadastrado.`
      : `${same.name} está nos arquivados. Reative-o.`
  if (problem.value || qty === null) return
  const live = casa.products?.find((product) => product.id === editing.value?.id)
  if (editing.value && live && live.version !== editing.value.version) {
    editing.value = live
    problem.value = `${live.name} mudou enquanto você editava (agora: ${qtyText(live.qty)} ${UNIT_LABEL[live.unit]}). Confira e salve de novo.`
    return
  }
  const fields: ProductFields = {
    name,
    qty,
    minQty,
    unit: form.unit,
    location: form.location,
    active: true,
    expiryDate: form.expiryDate || null,
    category: form.category.trim() || null,
    brand: form.brand.trim() || null,
    personId: form.personId || null,
  }
  if (await write(editing.value, fields, `${name}: salvo.`)) {
    reset()
    // Os campos ficam bloqueados ao gravar e perdem o foco: devolve ao primeiro.
    await nextTick(() => document.getElementById('casa-produto-nome')?.focus())
  }
}

/** Sem bloqueio: a quantidade local muda na hora, e toques seguidos entram em fila com a versão certa. */
async function step(product: CasaProduct, delta: number): Promise<void> {
  const qty = Math.min(CASA_MAX_QTY, Math.max(0, roundQty(product.qty + delta)))
  problem.value = ''
  message.value = ''
  try {
    await casa.saveProducts(
      [{ current: product, fields: { ...fieldsOf(product), qty } }],
      props.uid,
    )
  } catch {
    problem.value = `A quantidade de ${product.name} não foi salva. Confira e tente de novo.`
  }
}

async function setActive(product: CasaProduct, active: boolean): Promise<void> {
  const text = active ? `${product.name}: reativado.` : `${product.name}: arquivado.`
  const saved = await write(product, { ...fieldsOf(product), active }, text)
  if (saved && editing.value?.id === product.id) reset()
}

// ---------- Contagem digitada ou ditada ----------

const canDictate = dictationSupported()
const text = ref('')
const partial = ref('')
const listening = ref(false)
const voiceProblem = ref('')
const review = ref<SpokenItem[] | null>(null)
let dictation: Dictation | null = null

function toggleDictation(): void {
  voiceProblem.value = ''
  if (listening.value) {
    dictation?.stop()
    return
  }
  try {
    dictation = startDictation(props.locale, {
      onPhrase: (phrase) => {
        text.value = [text.value.trim(), phrase].filter(Boolean).join('\n')
      },
      onPartial: (phrase) => {
        partial.value = phrase
      },
      onEnd: (reason) => {
        listening.value = false
        partial.value = ''
        voiceProblem.value = reason ?? ''
      },
    })
    listening.value = true
  } catch {
    voiceProblem.value = 'Não foi possível começar o ditado. Digite os itens.'
  }
}
onUnmounted(() => dictation?.abort())

function openReview(): void {
  const items = parseStockText(text.value)
  message.value = ''
  voiceProblem.value =
    items.length > CASA_MAX_ITEMS ? `Revise até ${CASA_MAX_ITEMS} itens por vez.` : ''
  if (items.length && !voiceProblem.value) review.value = items
}

function reviewed(count: number): void {
  review.value = null
  text.value = ''
  message.value = count === 1 ? '1 produto atualizado.' : `${count} produtos atualizados.`
}
</script>

<template>
  <p v-if="!casa.products" class="text-sm text-muted-foreground">
    O estoque não está disponível agora.
  </p>
  <div v-else class="space-y-6">
    <section aria-labelledby="casa-estoque" :class="sectionClass" class="space-y-4">
      <h2 id="casa-estoque" :class="sectionTitleClass">Produtos e estoque</h2>
      <form v-if="canEdit" class="space-y-3" @submit.prevent="save">
        <fieldset :disabled="busy" class="flex flex-wrap items-end gap-3">
          <legend class="sr-only">Dados do produto</legend>
          <div class="min-w-0 basis-56 space-y-1">
            <label for="casa-produto-nome" class="text-sm font-medium">Produto</label>
            <input id="casa-produto-nome" v-model="form.name" :class="fieldClass" maxlength="120" />
          </div>
          <div class="w-28 space-y-1">
            <label for="casa-produto-qtd" class="text-sm font-medium">Quantidade</label>
            <input
              id="casa-produto-qtd"
              v-model="form.qty"
              inputmode="decimal"
              :class="fieldClass"
            />
          </div>
          <div class="w-24 space-y-1">
            <label for="casa-produto-unidade" class="text-sm font-medium">Unidade</label>
            <select id="casa-produto-unidade" v-model="form.unit" :class="fieldClass">
              <option v-for="unit in CASA_UNITS" :key="unit" :value="unit">
                {{ UNIT_LABEL[unit] }}
              </option>
            </select>
          </div>
          <div class="w-40 space-y-1">
            <label for="casa-produto-local" class="text-sm font-medium">Local</label>
            <select id="casa-produto-local" v-model="form.location" :class="fieldClass">
              <option v-for="place in CASA_LOCATIONS" :key="place" :value="place">
                {{ LOCATION_LABEL[place] }}
              </option>
            </select>
          </div>
          <div class="w-40 space-y-1">
            <label for="casa-produto-minimo" class="text-sm font-medium">Mínimo (opcional)</label>
            <input
              id="casa-produto-minimo"
              v-model="form.minQty"
              inputmode="decimal"
              :class="fieldClass"
            />
          </div>
        </fieldset>
        <details
          :open="showMore"
          class="text-sm"
          @toggle="showMore = ($event.target as HTMLDetailsElement).open"
        >
          <summary class="cursor-pointer py-2">
            Validade, categoria, marca e dono (opcional)
          </summary>
          <fieldset :disabled="busy" class="flex flex-wrap items-end gap-3 pt-1">
            <legend class="sr-only">Dados opcionais do produto</legend>
            <datalist id="casa-produto-categorias">
              <option v-for="category in categories" :key="category" :value="category" />
            </datalist>
            <div class="w-40 space-y-1">
              <label for="casa-produto-validade" class="text-sm font-medium">Validade</label>
              <input
                id="casa-produto-validade"
                v-model="form.expiryDate"
                type="date"
                :class="fieldClass"
              />
            </div>
            <div class="min-w-0 basis-44 space-y-1">
              <label for="casa-produto-categoria" class="text-sm font-medium">Categoria</label>
              <input
                id="casa-produto-categoria"
                v-model="form.category"
                list="casa-produto-categorias"
                maxlength="60"
                autocomplete="off"
                :class="fieldClass"
              />
            </div>
            <div class="min-w-0 basis-44 space-y-1">
              <label for="casa-produto-marca" class="text-sm font-medium">Marca</label>
              <input
                id="casa-produto-marca"
                v-model="form.brand"
                maxlength="60"
                autocomplete="off"
                :class="fieldClass"
              />
            </div>
            <div class="w-44 space-y-1">
              <label for="casa-produto-dono" class="text-sm font-medium">De quem é</label>
              <select id="casa-produto-dono" v-model="form.personId" :class="fieldClass">
                <option value="">De todos</option>
                <option v-for="person in people" :key="person.id" :value="person.id">
                  {{ person.name }}
                </option>
              </select>
            </div>
          </fieldset>
        </details>
        <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
        <div class="flex flex-wrap gap-2">
          <Button type="submit" :busy="busy">
            {{ editing ? 'Salvar alterações' : 'Adicionar produto' }}
          </Button>
          <Button v-if="editing" variant="ghost" @click="reset">Cancelar</Button>
        </div>
      </form>
      <p v-if="message" role="status" class="text-sm text-muted-foreground">{{ message }}</p>

      <section v-if="useSoon.length" aria-labelledby="casa-usar-logo" class="text-sm">
        <h3 id="casa-usar-logo" class="font-medium">Perto de vencer ({{ useSoon.length }})</h3>
        <ul>
          <li v-for="product in useSoon" :key="product.id" class="wrap-anywhere">
            {{ product.name }}:
            <span class="text-destructive">{{ warnings.get(product.id) }}</span>
          </li>
        </ul>
      </section>

      <p v-if="!byLocation.length" :class="emptyClass">Nenhum produto no estoque ainda.</p>
      <div v-for="group in byLocation" :key="group.location">
        <h3 class="text-sm font-medium">{{ LOCATION_LABEL[group.location] }}</h3>
        <ul :class="ruledListClass" class="text-sm">
          <li
            v-for="product in group.products"
            :key="product.id"
            class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2"
          >
            <span class="min-w-0">
              <span class="wrap-anywhere">{{ product.name }}</span>
              <span
                v-if="detailsOf(product)"
                class="block text-xs wrap-anywhere text-muted-foreground"
              >
                {{ detailsOf(product) }}
              </span>
              <span v-if="isLow(product)" class="block text-destructive">
                Abaixo do mínimo de {{ qtyText(product.minQty ?? 0) }}
                {{ UNIT_LABEL[product.unit] }}
              </span>
            </span>
            <span class="flex flex-wrap items-center gap-1">
              <Button
                v-if="canEdit"
                variant="outline"
                size="sm"
                :disabled="product.qty === 0"
                :aria-label="`Tirar 1 de ${product.name}`"
                @click="step(product, -1)"
              >
                −1
              </Button>
              <span class="min-w-16 text-center tabular-nums">
                {{ qtyText(product.qty) }} {{ UNIT_LABEL[product.unit] }}
              </span>
              <template v-if="canEdit">
                <Button
                  variant="outline"
                  size="sm"
                  :aria-label="`Pôr 1 em ${product.name}`"
                  @click="step(product, 1)"
                >
                  +1
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  :disabled="busy"
                  :aria-label="`Editar ${product.name}`"
                  @click="edit(product)"
                >
                  Editar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  :busy="busy"
                  :aria-label="`Arquivar ${product.name}`"
                  @click="setActive(product, false)"
                >
                  Arquivar
                </Button>
              </template>
            </span>
          </li>
        </ul>
      </div>
      <details v-if="archived.length" class="text-sm">
        <summary class="cursor-pointer py-2">Arquivados ({{ archived.length }})</summary>
        <ul :class="ruledListClass">
          <li
            v-for="product in archived"
            :key="product.id"
            class="flex items-center justify-between gap-3 py-2"
          >
            <span class="min-w-0 wrap-anywhere text-muted-foreground">{{ product.name }}</span>
            <Button
              v-if="canEdit"
              variant="ghost"
              size="sm"
              :busy="busy"
              :aria-label="`Reativar ${product.name}`"
              @click="setActive(product, true)"
            >
              Reativar
            </Button>
          </li>
        </ul>
      </details>
    </section>

    <CasaStockReview
      v-if="review && canEdit"
      title="Conferir a contagem"
      :items="review"
      mode="set"
      :uid="uid"
      @done="reviewed"
      @cancel="review = null"
    />
    <section
      v-else-if="canEdit"
      aria-labelledby="casa-contagem"
      :class="sectionClass"
      class="space-y-3"
    >
      <h2 id="casa-contagem" :class="sectionTitleClass">Contar o que há em casa</h2>
      <p class="text-sm text-muted-foreground">
        Diga ou escreva o total de cada produto, como "2 quilos de batata, 1 litro de leite". Você
        revisa antes de salvar.
      </p>
      <p v-if="canDictate" class="text-xs text-muted-foreground">
        O ditado é do navegador, que pode enviar o áudio ao serviço de voz dele. O LifeOS recebe só
        o texto e não guarda o áudio.
      </p>
      <p v-else class="text-xs text-muted-foreground">
        Este navegador não oferece ditado. Você pode escrever a lista.
      </p>
      <div class="space-y-1">
        <label for="casa-contagem-texto" class="text-sm font-medium">Itens e quantidades</label>
        <textarea
          id="casa-contagem-texto"
          v-model="text"
          :class="areaClass"
          maxlength="4000"
        ></textarea>
      </div>
      <p v-if="listening" role="status" class="text-sm">Ouvindo… {{ partial }}</p>
      <p v-if="voiceProblem" role="alert" class="text-sm text-destructive">{{ voiceProblem }}</p>
      <div class="flex flex-wrap gap-2">
        <Button v-if="canDictate" variant="outline" @click="toggleDictation">
          {{ listening ? 'Parar ditado' : 'Ditar' }}
        </Button>
        <Button :disabled="listening || !text.trim()" @click="openReview">Revisar itens</Button>
      </div>
    </section>
  </div>
</template>
