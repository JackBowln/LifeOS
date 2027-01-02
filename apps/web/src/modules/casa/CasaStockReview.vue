<script setup lang="ts">
import { onMounted, ref, useId } from 'vue'
import { CASA_LOCATIONS, CASA_UNITS, type CasaProduct } from '@lifeos/contracts'
import { useCasaStore } from '@/core/casa/casa.store'
import {
  LOCATION_LABEL,
  UNIT_LABEL,
  findProduct,
  qtyText,
  stockChanges,
  stockRows,
  type SpokenItem,
  type StockMode,
} from '@/core/casa/casa.stock'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { ruledListClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

const props = defineProps<{
  title: string
  items: SpokenItem[]
  mode: StockMode
  uid: string
  /** Compra ou dia do cardápio de origem: marcado como já usado no mesmo lote. */
  entryId?: string
}>()
const emit = defineEmits<{ done: [count: number]; cancel: [] }>()

const casa = useCasaStore()
const id = useId()
const heading = ref<HTMLElement | null>(null)
const rows = ref(stockRows(props.items, casa.products ?? []))
const problem = ref('')
const busy = ref(false)

onMounted(() => heading.value?.focus())

const match = (name: string): CasaProduct | null => findProduct(casa.products ?? [], name)

function hint(name: string): string {
  const product = match(name)
  if (!product) return props.mode === 'take' ? 'Não está no estoque' : 'Produto novo'
  const today = `${qtyText(product.qty)} ${UNIT_LABEL[product.unit]}`
  return { add: 'Soma ao que há', set: 'Substitui o que há', take: 'Desconta do que há' }[
    props.mode
  ].concat(`: ${today}`)
}

function addRow(): void {
  rows.value.push({ include: true, name: '', qty: '', unit: 'un', location: 'pantry' })
}

async function confirm(): Promise<void> {
  if (busy.value) return
  problem.value = ''
  const changes = stockChanges(rows.value, casa.products ?? [], props.mode)
  if (typeof changes === 'string') {
    problem.value = changes
    return
  }
  busy.value = true
  try {
    await casa.saveProducts(changes, props.uid, props.entryId ?? null)
    emit('done', changes.length)
  } catch {
    problem.value =
      'O estoque não foi alterado. Ele pode ter mudado em outro aparelho: confira e tente de novo.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section :aria-labelledby="`${id}-titulo`" :class="sectionClass" class="space-y-3">
    <h2
      :id="`${id}-titulo`"
      ref="heading"
      tabindex="-1"
      :class="sectionTitleClass"
      class="outline-none"
    >
      {{ title }}
    </h2>
    <p class="text-sm text-muted-foreground">
      Nada muda no estoque até você confirmar.
      <template v-if="mode === 'take'">
        Cada dia só desconta uma vez, e as quantidades do cardápio são da semana inteira: confira.
      </template>
      <template v-else> Para usar um produto já cadastrado, escreva o nome dele. </template>
    </p>
    <datalist :id="`${id}-produtos`">
      <option v-for="product in casa.products ?? []" :key="product.id" :value="product.name" />
    </datalist>
    <form class="space-y-3" @submit.prevent="confirm">
      <ul :class="ruledListClass">
        <li v-for="(row, index) in rows" :key="index" class="space-y-2 py-3">
          <label class="flex min-h-9 items-center gap-2 text-sm pointer-coarse:min-h-11">
            <input v-model="row.include" type="checkbox" />
            Incluir item {{ index + 1 }}
          </label>
          <div v-if="row.include" class="flex flex-wrap items-end gap-2">
            <div class="min-w-0 basis-56 space-y-1">
              <label :for="`${id}-${index}-nome`" class="text-xs text-muted-foreground">
                Produto {{ index + 1 }}
              </label>
              <input
                :id="`${id}-${index}-nome`"
                v-model="row.name"
                :list="`${id}-produtos`"
                :aria-describedby="`${id}-${index}-dica`"
                :class="fieldClass"
                maxlength="120"
              />
            </div>
            <div class="w-24 space-y-1">
              <label :for="`${id}-${index}-qtd`" class="text-xs text-muted-foreground">
                Quantidade {{ index + 1 }}
              </label>
              <input
                :id="`${id}-${index}-qtd`"
                v-model="row.qty"
                inputmode="decimal"
                :class="fieldClass"
              />
            </div>
            <span v-if="match(row.name)" class="flex h-10 items-center text-sm">
              {{ UNIT_LABEL[match(row.name)!.unit] }}
            </span>
            <template v-else-if="mode !== 'take'">
              <div class="w-24 space-y-1">
                <label :for="`${id}-${index}-unidade`" class="text-xs text-muted-foreground">
                  Unidade {{ index + 1 }}
                </label>
                <select :id="`${id}-${index}-unidade`" v-model="row.unit" :class="fieldClass">
                  <option v-for="unit in CASA_UNITS" :key="unit" :value="unit">
                    {{ UNIT_LABEL[unit] }}
                  </option>
                </select>
              </div>
              <div class="w-36 space-y-1">
                <label :for="`${id}-${index}-local`" class="text-xs text-muted-foreground">
                  Local {{ index + 1 }}
                </label>
                <select :id="`${id}-${index}-local`" v-model="row.location" :class="fieldClass">
                  <option v-for="place in CASA_LOCATIONS" :key="place" :value="place">
                    {{ LOCATION_LABEL[place] }}
                  </option>
                </select>
              </div>
            </template>
            <p :id="`${id}-${index}-dica`" class="w-full text-xs text-muted-foreground">
              {{ hint(row.name) }}
            </p>
          </div>
        </li>
      </ul>
      <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
      <div class="flex flex-wrap gap-2">
        <Button type="submit" :busy="busy">Confirmar no estoque</Button>
        <Button v-if="mode === 'take'" variant="outline" :disabled="busy" @click="addRow">
          Outro produto
        </Button>
        <Button variant="ghost" :disabled="busy" @click="emit('cancel')">Agora não</Button>
      </div>
    </form>
  </section>
</template>
