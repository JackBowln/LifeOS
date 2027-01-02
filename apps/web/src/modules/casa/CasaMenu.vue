<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import {
  CASA_DEFAULT_LIST_ID,
  CASA_WEEKDAYS,
  menuDates,
  menuStockEntryId,
  type CasaMenu,
} from '@lifeos/contracts'
import { CasaApiError } from '@/core/casa/casa.repo'
import { useCasaStore } from '@/core/casa/casa.store'
import {
  dishItems,
  isEmptyMenu,
  menuFields,
  menuListRows,
  mondayOf,
  readIngredients,
  shortDay,
  weekLabel,
  type MenuItem,
} from '@/core/casa/casa.menu'
import { parseMenuText } from '@/core/casa/casa.menu-text'
import { addDaysTo, todayIn } from '@/core/work/work.logic'
import { useConfirmStore } from '@/core/ui/confirm.store'
import { formatDateTime } from '@/shared/lib/format'
import CasaStockReview from './CasaStockReview.vue'
import MenuGuests from './MenuGuests.vue'
import Button from '@/shared/ui/Button.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'

const props = defineProps<{
  uid: string
  timeZone: string
  canEdit: boolean
  /** Espaço cujo dono é quem está vendo; nulo para os demais. */
  ownedId: string | null
}>()

const casa = useCasaStore()
const confirm = useConfirmStore()
const busy = ref(false)
const message = ref('')
const problem = ref('')

const thisWeek = computed(() => mondayOf(todayIn(props.timeZone)))
const week = ref(thisWeek.value)
const dates = computed(() => menuDates(week.value))

/** O que está gravado agora, e a versão em que a edição começou. */
const saved = computed(() => casa.menus?.find((menu) => menu.id === week.value) ?? null)
const base = ref<CasaMenu | null>(null)
const form = reactive(menuFields(null))
const dirty = computed(() => JSON.stringify(form) !== JSON.stringify(menuFields(base.value)))

function load(): void {
  base.value = saved.value
  Object.assign(form, menuFields(saved.value))
}
// Mudança feita em outro aparelho entra sozinha, menos por cima do que está sendo digitado.
watch(saved, () => !dirty.value && load(), { immediate: true })

async function mayDiscard(): Promise<boolean> {
  return (
    !dirty.value ||
    (await confirm.ask({
      title: 'Descartar as alterações do cardápio?',
      text: `O que você mudou em ${weekLabel(week.value)} não foi salvo e será perdido.`,
      action: 'Descartar alterações',
      destructive: true,
    }))
  )
}

function showWeek(target: string): void {
  week.value = target
  message.value = ''
  problem.value = ''
  pasteMessage.value = ''
  review.value = null
  cooked.value = null
  load()
}

async function openWeek(target: string): Promise<void> {
  if (target === week.value || !(await mayDiscard())) return
  showWeek(target)
  await nextTick(() => document.getElementById('casa-cardapio-semana')?.focus())
}

// ---------- Texto do e-mail: só preenche o formulário; quem grava é o "Salvar cardápio" ----------

const pasteBox = ref<HTMLDetailsElement | null>(null)
const pasted = ref('')
const pasteMessage = ref('')
const pasteProblem = ref('')

async function readPasted(): Promise<void> {
  const text = parseMenuText(pasted.value, todayIn(props.timeZone))
  const found = text.days.filter((day) => day).length
  pasteProblem.value = ''
  if (!found)
    pasteProblem.value =
      'Nenhum dia da semana foi reconhecido. Cada dia precisa do nome e do prato, como "Segunda-feira: Sopa".'
  else if (text.ingredients.length > 4000 || text.prep.length > 2000)
    pasteProblem.value = 'A lista de compras ou as preparações são longas demais para um cardápio.'
  if (pasteProblem.value || !(await mayDiscard())) return
  showWeek(text.week ?? week.value)
  const replaces = saved.value !== null && !isEmptyMenu(saved.value)
  // O que o texto não traz continua como estava.
  text.days.forEach((day, index) => day && (form.days[index] = day))
  form.ingredients = text.ingredients || form.ingredients
  form.prep = text.prep || form.prep
  const count = (value: string, one: string, many: string) => {
    const lines = value.split('\n').filter(Boolean).length
    return `${lines} ${lines === 1 ? one : many}`
  }
  pasteMessage.value = [
    `Encontrado no texto: ${found} ${found === 1 ? 'prato' : 'pratos'}, ${count(text.ingredients, 'ingrediente', 'ingredientes')} e ${count(text.prep, 'preparação', 'preparações')}.`,
    text.week ? '' : 'O texto não diz a semana: confira se é a que está aberta.',
    replaces ? 'Esta semana já tem um cardápio, que muda se você salvar.' : '',
    'Nada foi salvo ainda.',
  ]
    .filter(Boolean)
    .join(' ')
  pasted.value = ''
  if (pasteBox.value) pasteBox.value.open = false
  await nextTick(() => document.getElementById('casa-cardapio-semana')?.focus())
}

function discard(): void {
  problem.value = ''
  pasteMessage.value = ''
  load()
}

async function save(): Promise<void> {
  if (busy.value) return
  message.value = ''
  problem.value = ''
  const items = readIngredients(form.ingredients)
  if (typeof items === 'string') problem.value = items
  else if (!base.value && isEmptyMenu(form)) problem.value = 'Escreva pelo menos um prato.'
  else if ((saved.value?.version ?? -1) !== (base.value?.version ?? -1))
    problem.value =
      'Este cardápio mudou em outro aparelho. Copie o que quiser manter e use "Descartar alterações" para ver a versão atual.'
  if (problem.value) return
  busy.value = true
  try {
    const trimmed = {
      days: form.days.map(({ dish, note }) => ({ dish: dish.trim(), note: note.trim() })),
      ingredients: form.ingredients.trim(),
      prep: form.prep.trim(),
    }
    base.value = await casa.saveMenu(base.value, week.value, trimmed, props.uid)
    Object.assign(form, menuFields(base.value))
    review.value = null
    pasteMessage.value = ''
    message.value = 'Cardápio salvo.'
  } catch {
    problem.value = 'Não foi possível salvar o cardápio. Confira sua conexão e tente de novo.'
  } finally {
    busy.value = false
  }
}

// ---------- Lista de compras: só entra o que for marcado aqui ----------

const review = ref<MenuItem[] | null>(null)
const chosen = ref<string[]>([])
const targetList = ref(CASA_DEFAULT_LIST_ID)
const rows = computed(() =>
  menuListRows(review.value ?? [], casa.shopping, casa.products ?? [], targetList.value),
)
const chooseMissing = () => {
  chosen.value = rows.value.filter((row) => !row.onList).map((row) => row.name)
}
// O que já está em uma lista pode faltar na outra.
watch(targetList, chooseMissing)

async function openReview(): Promise<void> {
  message.value = ''
  problem.value = ''
  const items = readIngredients(form.ingredients)
  if (typeof items === 'string') {
    problem.value = items
    return
  }
  review.value = items
  // A lista escolhida antes pode ter sido removida.
  if (!casa.lists.some(({ id }) => id === targetList.value)) targetList.value = CASA_DEFAULT_LIST_ID
  chooseMissing()
  await nextTick(() => document.getElementById('casa-cardapio-revisao')?.focus())
}

async function addToList(): Promise<void> {
  if (busy.value) return
  problem.value = ''
  const items = rows.value
    .filter((row) => !row.onList && chosen.value.includes(row.name))
    .map(({ name, qty }) => ({ name, qty }))
  if (items.length === 0) {
    problem.value = 'Marque pelo menos um item.'
    return
  }
  busy.value = true
  try {
    const count = await casa.addMenuItems(week.value, items, targetList.value, props.uid)
    review.value = null
    message.value =
      count === 1
        ? '1 item entrou na lista de compras.'
        : `${count} itens entraram na lista de compras.`
  } catch {
    problem.value =
      'Nada entrou na lista. Ela pode ter mudado em outro aparelho: confira e tente de novo.'
  } finally {
    busy.value = false
  }
}

// ---------- Prato feito: desconta do estoque uma vez por dia, depois da revisão ----------

/** Dia em revisão; 0 é segunda-feira. */
const cooked = ref<number | null>(null)
const stockMessage = ref('')
const dishes = computed(() => {
  // Sem saber o que já saiu, não dá para oferecer de novo.
  if (!saved.value || !casa.stockEntries || !casa.products) return []
  const used = new Set(casa.stockEntries.map((entry) => entry.id))
  return saved.value.days.flatMap(({ dish }, day) =>
    dish ? [{ day, dish, used: used.has(menuStockEntryId(week.value, day)) }] : [],
  )
})

function openCooked(day: number): void {
  stockMessage.value = ''
  cooked.value = day
}

function taken(count: number): void {
  const day = CASA_WEEKDAYS[cooked.value!]
  cooked.value = null
  stockMessage.value = `${day}: ${count === 1 ? '1 produto descontado' : `${count} produtos descontados`} do estoque.`
}

// ---------- E-mail ----------

const lastSent = computed(
  () =>
    (casa.menuSends ?? [])
      .flatMap((send) => (send.weekStart === week.value && send.sentAt ? [send.sentAt] : []))
      .sort()
      .at(-1) ?? null,
)
/** O mesmo pedido repetido depois de uma falha não chega duas vezes. */
let request = { key: '', id: '' }

async function sendEmail(): Promise<void> {
  if (busy.value || !saved.value) return
  const ok = await confirm.ask({
    title: 'Enviar o cardápio por e-mail?',
    text: `O cardápio de ${weekLabel(week.value)} vai para as pessoas deste espaço que ligaram o cardápio em Configurações, em E-mails, e para quem aceitou receber sem ter conta.`,
    action: 'Enviar e-mail',
  })
  // Com o diálogo aberto, o cardápio pode ter mudado em outro aparelho.
  if (!ok || busy.value || !saved.value) return
  message.value = ''
  problem.value = ''
  const key = `${saved.value.workspaceId}/${saved.value.id}/${saved.value.version}`
  if (request.key !== key) request = { key, id: crypto.randomUUID() }
  busy.value = true
  try {
    const count = await casa.sendMenu(week.value, request.id)
    request = { key: '', id: '' }
    message.value =
      count === 1 ? 'E-mail enviado a 1 pessoa.' : `E-mail enviado a ${count} pessoas.`
  } catch (failure) {
    problem.value =
      failure instanceof CasaApiError ? failure.message : 'Não foi possível enviar o e-mail agora.'
  } finally {
    busy.value = false
  }
}

const history = computed(() =>
  (casa.menus ?? []).filter((menu) => !isEmptyMenu(menu)).sort((a, b) => b.id.localeCompare(a.id)),
)
const dishCount = (menu: CasaMenu): string => {
  const count = menu.days.filter((day) => day.dish).length
  return count === 1 ? '1 prato' : `${count} pratos`
}
</script>

<template>
  <p v-if="casa.menus === null" class="text-sm text-muted-foreground">
    O cardápio não está disponível agora.
  </p>
  <template v-else>
    <section aria-labelledby="casa-cardapio-semana" :class="sectionClass" class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="casa-cardapio-semana" tabindex="-1" :class="sectionTitleClass" class="outline-none">
          Semana de {{ weekLabel(week) }}
        </h2>
        <div class="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            :disabled="busy"
            @click="openWeek(addDaysTo(week, -7))"
          >
            Semana anterior
          </Button>
          <Button
            v-if="week !== thisWeek"
            variant="outline"
            size="sm"
            :disabled="busy"
            @click="openWeek(thisWeek)"
          >
            Esta semana
          </Button>
          <Button
            variant="outline"
            size="sm"
            :disabled="busy"
            @click="openWeek(addDaysTo(week, 7))"
          >
            Próxima semana
          </Button>
        </div>
      </div>

      <details v-if="canEdit" ref="pasteBox" class="text-sm">
        <summary class="cursor-pointer py-2">Preencher com o texto do e-mail</summary>
        <form class="space-y-3 pt-1" @submit.prevent="readPasted">
          <div class="space-y-1">
            <label for="casa-cardapio-texto" class="text-sm font-medium">Texto do e-mail</label>
            <textarea
              id="casa-cardapio-texto"
              v-model="pasted"
              aria-describedby="casa-cardapio-texto-dica"
              :class="areaClass"
              rows="8"
              maxlength="20000"
            />
            <p id="casa-cardapio-texto-dica" class="text-xs text-muted-foreground">
              Cole o e-mail inteiro. Os pratos, os ingredientes e as preparações vão para os campos
              abaixo, para você conferir antes de salvar.
            </p>
          </div>
          <p v-if="pasteProblem" role="alert" class="text-sm text-destructive">
            {{ pasteProblem }}
          </p>
          <Button type="submit" variant="outline" :disabled="busy || !pasted.trim()">
            Preencher o cardápio
          </Button>
        </form>
      </details>
      <p v-if="pasteMessage" role="status" class="text-sm">{{ pasteMessage }}</p>

      <form v-if="canEdit" class="space-y-4" @submit.prevent="save">
        <fieldset :disabled="busy" class="space-y-4">
          <legend class="sr-only">Pratos da semana</legend>
          <div
            v-for="(day, index) in form.days"
            :key="index"
            class="grid gap-2 sm:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)] sm:items-center"
          >
            <span class="text-sm font-medium">
              {{ CASA_WEEKDAYS[index] }}
              <span class="font-normal text-muted-foreground">{{ shortDay(dates[index]!) }}</span>
            </span>
            <input
              v-model="day.dish"
              :aria-label="`Prato de ${CASA_WEEKDAYS[index]}`"
              placeholder="Prato"
              :class="fieldClass"
              maxlength="120"
            />
            <input
              v-model="day.note"
              :aria-label="`Observação de ${CASA_WEEKDAYS[index]}`"
              placeholder="Observação (opcional)"
              :class="fieldClass"
              maxlength="200"
            />
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="space-y-1">
              <label for="casa-cardapio-ingredientes" class="text-sm font-medium">
                Ingredientes
              </label>
              <textarea
                id="casa-cardapio-ingredientes"
                v-model="form.ingredients"
                aria-describedby="casa-cardapio-ingredientes-dica"
                :class="areaClass"
                rows="6"
                maxlength="4000"
              />
              <p id="casa-cardapio-ingredientes-dica" class="text-xs text-muted-foreground">
                Um por linha, com a quantidade depois de dois-pontos. Exemplo: Batata: 2 kg
              </p>
            </div>
            <div class="space-y-1">
              <label for="casa-cardapio-preparo" class="text-sm font-medium">
                Preparações que podem ser adiantadas
              </label>
              <textarea
                id="casa-cardapio-preparo"
                v-model="form.prep"
                :class="areaClass"
                rows="6"
                maxlength="2000"
              />
            </div>
          </div>
        </fieldset>
        <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
        <p v-if="message" role="status" class="text-sm">{{ message }}</p>
        <div class="flex flex-wrap gap-2">
          <Button type="submit" :busy="busy" :disabled="!dirty">Salvar cardápio</Button>
          <Button v-if="dirty" variant="ghost" :disabled="busy" @click="discard">
            Descartar alterações
          </Button>
          <template v-else-if="saved">
            <Button variant="outline" :disabled="busy || !saved.ingredients" @click="openReview">
              Escolher itens para a lista
            </Button>
            <Button variant="outline" :disabled="busy || isEmptyMenu(saved)" @click="sendEmail">
              Enviar por e-mail
            </Button>
          </template>
        </div>
      </form>
      <template v-else-if="saved && !isEmptyMenu(saved)">
        <dl class="divide-y divide-border text-sm">
          <template v-for="(day, index) in saved.days" :key="index">
            <div v-if="day.dish || day.note" class="py-2 sm:flex sm:gap-2">
              <dt class="font-medium sm:w-36 sm:shrink-0">
                {{ CASA_WEEKDAYS[index] }}
                <span class="font-normal text-muted-foreground">{{ shortDay(dates[index]!) }}</span>
              </dt>
              <dd class="min-w-0 wrap-anywhere">
                {{ day.dish }}
                <span v-if="day.note" class="block text-muted-foreground">{{ day.note }}</span>
              </dd>
            </div>
          </template>
        </dl>
        <div v-if="saved.ingredients" class="space-y-1 text-sm">
          <h3 class="font-medium">Ingredientes</h3>
          <p class="wrap-anywhere whitespace-pre-line">{{ saved.ingredients }}</p>
        </div>
        <div v-if="saved.prep" class="space-y-1 text-sm">
          <h3 class="font-medium">Preparações que podem ser adiantadas</h3>
          <p class="wrap-anywhere whitespace-pre-line">{{ saved.prep }}</p>
        </div>
      </template>
      <p v-else :class="emptyClass">Nenhum cardápio salvo para esta semana.</p>
      <p v-if="lastSent" class="text-xs text-muted-foreground">
        Último envio por e-mail: {{ formatDateTime(lastSent, timeZone) }}
      </p>
    </section>

    <section
      v-if="review && !dirty && canEdit"
      aria-labelledby="casa-cardapio-revisao"
      :class="sectionClass"
      class="space-y-3"
    >
      <h2 id="casa-cardapio-revisao" tabindex="-1" :class="sectionTitleClass" class="outline-none">
        Itens para a lista de compras
      </h2>
      <p class="text-sm text-muted-foreground">Nada entra na lista até você confirmar.</p>
      <form class="space-y-3" @submit.prevent="addToList">
        <div v-if="casa.lists.length > 1" class="space-y-1">
          <label for="casa-cardapio-lista" class="text-sm font-medium">Lista</label>
          <select
            id="casa-cardapio-lista"
            v-model="targetList"
            :class="fieldClass"
            class="max-w-xs"
            :disabled="busy"
          >
            <option v-for="list in casa.lists" :key="list.id" :value="list.id">
              {{ list.name }}
            </option>
          </select>
        </div>
        <ul :class="ruledListClass">
          <li v-for="row in rows" :key="row.name">
            <label class="flex min-h-11 flex-wrap items-center gap-x-2 py-2 text-sm">
              <input v-model="chosen" type="checkbox" :value="row.name" :disabled="row.onList" />
              <span>{{ row.name }}</span>
              <span v-if="row.qty" class="text-muted-foreground">{{ row.qty }}</span>
              <span v-if="row.onList" class="text-muted-foreground">(já está na lista)</span>
              <span v-else-if="row.stock" class="text-muted-foreground">
                (no estoque: {{ row.stock }})
              </span>
            </label>
          </li>
        </ul>
        <div class="flex flex-wrap gap-2">
          <Button type="submit" :busy="busy">Pôr na lista</Button>
          <Button variant="ghost" :disabled="busy" @click="review = null">Agora não</Button>
        </div>
      </form>
    </section>

    <CasaStockReview
      v-if="cooked !== null && saved && canEdit"
      :key="menuStockEntryId(week, cooked)"
      :title="`Descontar do estoque: ${saved.days[cooked]?.dish}`"
      :items="dishItems(saved, cooked, casa.products ?? [])"
      mode="take"
      :uid="uid"
      :entry-id="menuStockEntryId(week, cooked)"
      @done="taken"
      @cancel="cooked = null"
    />
    <section
      v-else-if="dishes.length && canEdit"
      aria-labelledby="casa-cardapio-feitos"
      :class="sectionClass"
      class="space-y-3"
    >
      <h2 id="casa-cardapio-feitos" :class="sectionTitleClass">Pratos feitos</h2>
      <p class="text-sm text-muted-foreground">
        Depois de cozinhar, desconte do estoque o que usou. Você confere antes.
      </p>
      <p v-if="stockMessage" role="status" class="text-sm">{{ stockMessage }}</p>
      <ul :class="ruledListClass" class="text-sm">
        <li
          v-for="entry in dishes"
          :key="entry.day"
          class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2"
        >
          <span class="min-w-0 wrap-anywhere">
            {{ entry.dish }}
            <span class="block text-muted-foreground">{{ CASA_WEEKDAYS[entry.day] }}</span>
          </span>
          <span v-if="entry.used" class="text-muted-foreground">Já descontado</span>
          <Button
            v-else
            variant="outline"
            size="sm"
            :aria-label="`Descontar do estoque, ${CASA_WEEKDAYS[entry.day]}`"
            @click="openCooked(entry.day)"
          >
            Descontar do estoque
          </Button>
        </li>
      </ul>
    </section>

    <MenuGuests v-if="ownedId" :key="ownedId" :workspace-id="ownedId" />

    <section aria-labelledby="casa-cardapio-historico" :class="sectionClass" class="space-y-3">
      <h2 id="casa-cardapio-historico" :class="sectionTitleClass">Cardápios salvos</h2>
      <ul v-if="history.length" :class="ruledListClass" class="text-sm">
        <li
          v-for="menu in history"
          :key="menu.id"
          class="flex flex-wrap items-center justify-between gap-3 py-2"
        >
          <span>
            {{ weekLabel(menu.id) }}
            <span class="text-muted-foreground">{{ dishCount(menu) }}</span>
          </span>
          <span v-if="menu.id === week" class="text-muted-foreground">Aberta acima</span>
          <Button
            v-else
            variant="ghost"
            size="sm"
            :disabled="busy"
            :aria-label="`Abrir a semana de ${weekLabel(menu.id)}`"
            @click="openWeek(menu.id)"
          >
            Abrir
          </Button>
        </li>
      </ul>
      <p v-else :class="emptyClass">Nenhum cardápio salvo ainda.</p>
    </section>
  </template>
</template>
