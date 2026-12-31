<script setup lang="ts">
import { computed, nextTick, reactive, ref, shallowRef, watch } from 'vue'
import {
  CASA_CATEGORIES,
  CASA_MAX_ITEMS,
  CASA_MAX_PARTICIPANTS,
  CasaMoneyError,
  itemsWithExtras,
  purchaseLines,
  purchaseTotalCents,
  type CasaCategory,
  type CasaPurchase,
  type CasaShoppingItem,
  type SavePurchaseInput,
  type UserPreferences,
} from '@lifeos/contracts'
import { useCasaStore } from '@/core/casa/casa.store'
import { CasaApiError, shoppingPending } from '@/core/casa/casa.repo'
import { centsToAmountText, parseAmountToCents } from '@/core/finance/finance.logic'
import { makeThumbnail } from '@/core/attachments/attachment-image'
import {
  RECEIPT_MAX_SIDE,
  fileToBase64,
  receiptFileProblem,
  receiptRowsFromDraft,
} from '@/core/casa/casa.receipt'
import { isSamePurchase } from '@/core/casa/casa.retry'
import {
  METHOD_LABEL,
  emptyExtras,
  emptyRow,
  emptySplit,
  extrasToFields,
  purchaseToFields,
  readExtras,
  readItemSplits,
  readItems,
  readPayers,
  readSplit,
  type DraftItemRow,
  type SimpleMethod,
} from '@/core/casa/casa.form'
import { CATEGORY_LABEL } from '@/core/casa/casa.report'
import { itemsOfList, itemsText, sameItems, type ShoppingListView } from '@/core/casa/casa.shopping'
import { isOnline } from '@/core/offline/network'
import { useSheet } from '@/core/ui/useSheet'
import { todayIn } from '@/core/work/work.logic'
import { formatMoney } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import CasaShares from './CasaShares.vue'
import CasaSplitFields from './CasaSplitFields.vue'

/**
 * Registrar ou corrigir uma compra em quatro etapas, no lugar da página (ADR-138). Só apresenta: a
 * leitura dos campos e as contas são de `core/casa`.
 */
const props = defineProps<{
  currencies: readonly string[]
  defaultCurrency: string
  timeZone: string
  locale: UserPreferences['locale']
  nameOf: (personId: string) => string
  payersText: (purchase: Pick<CasaPurchase, 'payerId' | 'payers' | 'currency'>) => string
  stockedIds: ReadonlySet<string>
}>()
const emit = defineEmits<{ saved: [purchase: CasaPurchase, edited: boolean] }>()

const STEPS = computed(() => [
  review.value ? 'Conferência' : 'Itens',
  'Quem pagou',
  'Divisão',
  'Revisão',
])
const LAST = 3
const OFFLINE_LIST =
  'Sem internet: não dá para concluir a compra agora. O que você marcou na lista continua guardado.'
const EXTRA_LABEL = {
  discount: 'Desconto geral',
  delivery: 'Taxa de entrega',
  bags: 'Sacolas',
} as const
/** Contas que não fecham, ditas antes de enviar. O servidor confere de novo. */
const MONEY_PROBLEM: Record<CasaMoneyError['code'], string> = {
  'casa.split_mismatch':
    'A divisão não fecha com o valor da compra. Confira o valor de cada pessoa.',
  'casa.item_invalid': 'Um item tem desconto maior que o próprio valor.',
  'casa.total_invalid': 'O total da compra é alto demais.',
  'casa.extras_invalid':
    'O desconto geral passa do valor dos itens, ou não há item comprado para receber as taxas.',
  'casa.payers_mismatch': 'A soma do que cada pessoa pagou não é igual ao total da compra.',
}

const casa = useCasaStore()
const message = ref('')
const formError = ref('')
const step = ref(0)
const money = (cents: number) => formatMoney(cents, purchase.currency, props.locale)

const purchase = reactive({
  description: '',
  category: '' as CasaCategory | '',
  date: '',
  currency: '',
  payerId: '',
  /** Mais de uma pessoa pagou: valor digitado por pessoa. */
  manyPayers: false,
  paid: {} as Record<string, string>,
  extras: emptyExtras(),
  participantIds: [] as string[],
  /** Casal ou grupo escolhido; vazio quando as pessoas são marcadas uma a uma. */
  groupId: '',
  items: [emptyRow()],
  /** Cada item com as próprias pessoas e forma de divisão. */
  byItem: false,
  split: emptySplit(),
})
const method = computed({
  get: () => (purchase.byItem ? 'items' : purchase.split.method),
  set: (value: SimpleMethod | 'items') => {
    purchase.byItem = value === 'items'
    if (value !== 'items') purchase.split.method = value
  },
})

/** Compra aberta para edição, como estava ao abrir; nula ao registrar uma nova. */
const editing = ref<CasaPurchase | null>(null)
/** Quem já saiu da casa continua na compra em que estava. */
const formPeople = computed(() => {
  const kept = editing.value
  return casa.people
    .filter(
      ({ id, active }) =>
        active ||
        (kept &&
          (kept.payerId === id ||
            kept.payers?.some(({ personId }) => personId === id) ||
            kept.participantIds.includes(id))),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
})
const activeIds = computed(() => casa.activePeople.map((person) => person.id))
const participantsOrder = computed(() => formPeople.value.map((person) => person.id))
/** Pessoas que o formulário já conhece: quem entra depois começa marcado para dividir. */
let knownPeople = new Set<string>()
/** Um id por compra, não por clique: assim o servidor reconhece a nova tentativa e não duplica. */
let purchaseId: string = crypto.randomUUID()
const purchaseBusy = ref(false)

/**
 * Lista de compras que está sendo concluída (LIFE-121), com os itens como foram conferidos; nula nas
 * outras compras. O total da nota é o preço do único item da compra.
 */
const review = shallowRef<{ list: ShoppingListView; items: CasaShoppingItem[] } | null>(null)
const isBought = ({ state }: CasaShoppingItem) => state === 'bought'
const listBought = computed(() => review.value?.items.filter(isBought) ?? [])
const listMissing = computed(() => review.value?.items.filter((item) => !isBought(item)) ?? [])
/** Itens do primeiro envio: se a resposta se perder, eles já saíram da lista, e o pedido tem de ser igual. */
let sentItemIds: string[] | null = null

function reviewList(list: ShoppingListView): void {
  review.value = { list, items: itemsOfList(casa.shopping, list.id) }
  sentItemIds = null
}

/** O que impede enviar a lista conferida, ou nulo. Se ela mudou, mostra a atual para nova conferência. */
async function listProblem(): Promise<string | null> {
  if (!review.value) return null
  if (!isOnline.value) return OFFLINE_LIST
  if (sentItemIds) return null
  const { list, items } = review.value
  const current = itemsOfList(casa.shopping, list.id)
  if (!sameItems(items, current)) {
    reviewList(list)
    await goTo(0)
    return 'A lista mudou depois da conferência. Nada foi gravado. Confira de novo.'
  }
  if (shoppingPending(current))
    return 'A lista ainda está sendo enviada para a conta. Tente de novo em alguns segundos.'
  return null
}

function resetPurchase(): void {
  editing.value = null
  review.value = null
  sentItemIds = null
  purchaseId = crypto.randomUUID()
  purchase.description = ''
  purchase.category = ''
  purchase.date = todayIn(props.timeZone, new Date())
  purchase.currency = props.defaultCurrency
  purchase.payerId = activeIds.value[0] ?? ''
  purchase.manyPayers = false
  purchase.paid = {}
  purchase.extras = emptyExtras()
  purchase.participantIds = [...activeIds.value]
  purchase.groupId = ''
  purchase.items = [emptyRow()]
  purchase.byItem = false
  purchase.split = emptySplit()
  knownPeople = new Set(activeIds.value)
}

function fillFrom(entry: CasaPurchase): void {
  const fields = purchaseToFields(entry)
  editing.value = entry
  purchaseId = entry.id
  purchase.description = entry.description
  purchase.category = entry.category ?? ''
  purchase.date = entry.date
  purchase.currency = entry.currency
  purchase.payerId = entry.payerId
  purchase.manyPayers = entry.payers !== undefined
  purchase.paid = Object.fromEntries(
    (entry.payers ?? []).map(({ personId, cents }) => [personId, centsToAmountText(cents)]),
  )
  purchase.extras = extrasToFields(entry.extras)
  purchase.participantIds = [...entry.participantIds]
  purchase.groupId = entry.groupId ?? ''
  purchase.items = fields.items
  purchase.byItem = fields.method === 'items'
  purchase.split = fields.split
  // Ninguém entra sozinho numa compra antiga.
  knownPeople = new Set(casa.people.map((person) => person.id))
}

watch(participantsOrder, (active) => {
  for (const id of active) {
    if (!knownPeople.has(id)) {
      knownPeople.add(id)
      if (!purchase.groupId && !editing.value) purchase.participantIds.push(id)
    }
  }
  purchase.participantIds = purchase.participantIds.filter((id) => active.includes(id))
  if (!active.includes(purchase.payerId)) purchase.payerId = active[0] ?? ''
})

/** Casais e grupos ativos, com os membros ativos na ordem das pessoas (quem vem antes leva o centavo). */
const splitGroups = computed(() =>
  (casa.groups ?? [])
    .filter((group) => group.active)
    .map((group) => ({
      ...group,
      memberIds: activeIds.value.filter((id) => group.memberIds.includes(id)),
    }))
    .filter((group) => group.memberIds.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
)

function chooseGroup(id: string): void {
  purchase.groupId = id
  purchase.participantIds = [
    ...(splitGroups.value.find((group) => group.id === id)?.memberIds ?? activeIds.value),
  ]
}

// O grupo escolhido pode mudar em outro aparelho enquanto a compra é preenchida.
watch(splitGroups, (groups) => {
  // Numa compra antiga vale quem dividiu na época.
  if (!purchase.groupId || editing.value) return
  const group = groups.find((entry) => entry.id === purchase.groupId)
  if (group) purchase.participantIds = [...group.memberIds]
  else purchase.groupId = ''
})

function toggleParticipant(id: string, checked: boolean): void {
  purchase.groupId = ''
  purchase.participantIds = checked
    ? [...purchase.participantIds, id]
    : purchase.participantIds.filter((value) => value !== id)
}

function addRow(): void {
  if (purchase.items.length < CASA_MAX_ITEMS) {
    purchase.items.push(emptyRow())
  }
}

function removeRow(index: number): void {
  if (purchase.items.length > 1) purchase.items.splice(index, 1)
}

/** Pessoas de um item: as da compra, menos as desmarcadas nele. */
function rowPeople(row: DraftItemRow): { id: string; name: string }[] {
  return splitPeople.value.filter((person) => !row.excluded.includes(person.id))
}
const splitPeople = computed(() =>
  purchase.participantIds.map((id) => ({ id, name: props.nameOf(id) })),
)
function toggleRowPerson(row: DraftItemRow, id: string, checked: boolean): void {
  row.excluded = checked ? row.excluded.filter((value) => value !== id) : [...row.excluded, id]
}

/** Itens e divisão digitados, ou o problema a mostrar. */
function readDivision():
  Pick<SavePurchaseInput, 'items' | 'extras' | 'participantIds' | 'split'> | string {
  const participantIds = [...purchase.participantIds]
  if (participantIds.length === 0) return 'Escolha pelo menos uma pessoa para dividir.'
  if (participantIds.length > CASA_MAX_PARTICIPANTS) return 'Participantes demais.'
  const read = readItems(purchase.items)
  if (typeof read === 'string') return read
  const extras = readExtras(purchase.extras)
  if (typeof extras === 'string') return extras
  const split = purchase.byItem
    ? readItemSplits(
        read.map(({ row }) => row),
        participantIds,
        props.nameOf,
      )
    : readSplit(purchase.split, participantIds, props.nameOf)
  if (typeof split === 'string') return split
  return {
    items: read.map(({ item }) => item),
    ...(extras ? { extras } : {}),
    participantIds,
    split,
  }
}

/** Valor de cada linha já com taxas e desconto, para quem divide por item com valor fixo. */
const rowTotals = computed(() => {
  const read = readItems(purchase.items)
  const extras = readExtras(purchase.extras)
  if (typeof read === 'string' || typeof extras === 'string') return new Map<DraftItemRow, string>()
  try {
    const totals = itemsWithExtras(
      read.map(({ item }) => item),
      extras,
    )
    return new Map(read.map(({ row }, index) => [row, money(totals[index]!.totalCents)]))
  } catch {
    return new Map<DraftItemRow, string>()
  }
})

/** Quem pagou, ou o problema a mostrar. O total inválido já foi dito na etapa dos itens. */
function readPaid(
  division: Pick<SavePurchaseInput, 'items' | 'extras'>,
): Pick<SavePurchaseInput, 'payerId' | 'payers'> | string {
  const { payerId } = purchase
  if (!purchase.manyPayers) return payerId ? { payerId } : 'Escolha quem pagou.'
  let total: number
  try {
    total = purchaseTotalCents(division.items, division.extras)
  } catch {
    return { payerId }
  }
  return readPayers(purchase.paid, participantsOrder.value, total, props.nameOf, money)
}

/** Mostra a conta antes de registrar, só quando ela fecha. */
const preview = computed(() => {
  const division = readDivision()
  if (typeof division === 'string') return null
  try {
    purchaseLines(division)
    return { ...division, currency: purchase.currency }
  } catch {
    return null
  }
})

function buildPurchaseInput(): SavePurchaseInput | string {
  const description = purchase.description.trim()
  if (!description) return 'Informe uma descrição para a compra.'
  const division = readDivision()
  if (typeof division === 'string') return division
  const paid = readPaid(division)
  if (typeof paid === 'string') return paid
  return {
    workspaceId: casa.workspaceId ?? '',
    purchaseId,
    date: purchase.date,
    description,
    ...(purchase.category ? { category: purchase.category } : {}),
    currency: purchase.currency,
    ...paid,
    ...(purchase.groupId ? { groupId: purchase.groupId } : {}),
    ...division,
    ...(editing.value ? { baseVersion: editing.value.version ?? 0 } : {}),
    ...(review.value
      ? {
          listId: review.value.list.id,
          shoppingItemIds: sentItemIds ?? listBought.value.map(({ id }) => id),
        }
      : {}),
  }
}

const groupNames = computed(() => new Map(casa.groups?.map((group) => [group.id, group.name])))

// ---------- Recibo: leitura assistida, só preenche os itens para revisão ----------

const receiptFile = ref<File | null>(null)
const receiptConsent = ref(false)
const receiptBusy = ref(false)
const receiptWarnings = ref<string[]>([])

function onReceiptFile(event: Event): void {
  const file = (event.target as HTMLInputElement).files?.[0] ?? null
  formError.value = ''
  receiptWarnings.value = []
  const problem = file ? receiptFileProblem(file) : null
  if (problem) {
    formError.value = problem
    receiptFile.value = null
    return
  }
  receiptFile.value = file
}

async function readReceiptPhoto(): Promise<void> {
  const file = receiptFile.value
  if (!file || !receiptConsent.value || !casa.workspaceId) return
  receiptBusy.value = true
  formError.value = ''
  const target = purchaseId
  try {
    const draft = await casa.readReceipt({
      workspaceId: casa.workspaceId,
      imageBase64: await fileToBase64(await makeThumbnail(file, RECEIPT_MAX_SIDE)),
      mimeType: 'image/jpeg',
      consent: true,
    })
    // A pessoa desistiu desta compra durante a leitura: o rascunho não cai na seguinte.
    if (!open.value || target !== purchaseId) return
    const rows = receiptRowsFromDraft(draft)
    purchase.items = rows.length ? rows : [emptyRow()]
    receiptWarnings.value = [
      ...(draft.totalCents === null
        ? []
        : [`Total lido: ${money(draft.totalCents)}. Confira se bate com os itens.`]),
      ...draft.warnings,
    ]
    message.value = rows.length
      ? 'Rascunho do recibo pronto: confira os itens antes de registrar.'
      : 'Não encontrei itens nessa foto. Preencha à mão.'
  } catch (error) {
    formError.value =
      error instanceof CasaApiError ? error.message : 'Não foi possível ler a foto agora.'
  } finally {
    receiptBusy.value = false
  }
}

// ---------- Etapas ----------

/** Como o formulário estava ao abrir: igual a isto, sair não perde nada. */
let opened = ''
const { open, dismiss } = useSheet(() => JSON.stringify(purchase) !== opened, {
  title: 'Descartar a compra?',
  text: 'O que você preencheu ainda não foi salvo e será perdido.',
})
let opener: Element | null = null

/** Abre em branco, com uma compra antiga ou para concluir uma lista. Falso se a pessoa preferiu ficar na que está aberta. */
async function start(
  entry: CasaPurchase | null = null,
  list: ShoppingListView | null = null,
): Promise<boolean> {
  if (open.value && !(await dismiss())) return false
  opener = document.activeElement
  resetPurchase()
  if (entry) fillFrom(entry)
  if (list) {
    reviewList(list)
    purchase.description = list.name
    purchase.items = [{ ...emptyRow(), name: list.name }]
  }
  opened = JSON.stringify(purchase)
  message.value = ''
  formError.value = ''
  receiptFile.value = null
  receiptConsent.value = false
  receiptWarnings.value = []
  step.value = 0
  open.value = true
  await nextTick()
  window.scrollTo({ top: 0 })
  document.getElementById(entry || list ? 'casa-etapa' : 'casa-compra-descricao')?.focus()
  return true
}

// Fechou: o foco volta para o botão que abriu, ou para o que abre a próxima compra.
watch(open, async (isOpen) => {
  if (isOpen) return
  await nextTick()
  const back = opener instanceof HTMLElement && opener !== document.body && opener.isConnected
  if (back) (opener as HTMLElement).focus()
  if (!back || document.activeElement !== opener)
    document.getElementById('casa-nova-compra')?.focus()
})

function moneyProblem(run: () => unknown): string | null {
  try {
    run()
    return null
  } catch (error) {
    if (error instanceof CasaMoneyError) return MONEY_PROBLEM[error.code]
    throw error
  }
}

/** O que falta para sair de uma etapa, ou nulo. */
function problemIn(index: number): string | null {
  if (index === 0) {
    if (!purchase.description.trim()) return 'Informe uma descrição para a compra.'
    if (!purchase.date) return 'Informe a data da compra.'
    if (review.value) {
      if (!listBought.value.length)
        return 'Nenhum item está marcado como comprado. Cancele e marque na lista o que foi comprado.'
      if (!parseAmountToCents(purchase.items[0]!.price)) return 'Informe o total da nota.'
    }
  }
  const read = readItems(purchase.items)
  if (typeof read === 'string') return read
  const extras = readExtras(purchase.extras)
  if (typeof extras === 'string') return extras
  const items = read.map(({ item }) => item)
  if (index === 0) return moneyProblem(() => purchaseTotalCents(items, extras))
  if (index === 1) {
    const paid = readPaid({ items, ...(extras ? { extras } : {}) })
    return typeof paid === 'string' ? paid : null
  }
  const division = readDivision()
  return typeof division === 'string' ? division : moneyProblem(() => purchaseLines(division))
}

/** Vai até a etapa, ou para na primeira que ainda tem algo a corrigir. */
async function goTo(target: number): Promise<boolean> {
  let next = 0
  let problem: string | null = null
  while (next < target && !(problem = problemIn(next))) next += 1
  formError.value = problem ?? ''
  message.value = ''
  if (next !== step.value) {
    step.value = next
    await nextTick()
    window.scrollTo({ top: 0 })
    document.getElementById('casa-etapa')?.focus({ preventScroll: true })
  }
  return !problem
}

const totalText = computed(() => {
  const read = readItems(purchase.items)
  const extras = readExtras(purchase.extras)
  if (typeof read === 'string' || typeof extras === 'string') return ''
  try {
    return money(
      purchaseTotalCents(
        read.map(({ item }) => item),
        extras,
      ),
    )
  } catch {
    return ''
  }
})
const paidText = computed(() => {
  const division = readDivision()
  const paid = typeof division === 'string' ? division : readPaid(division)
  return typeof paid === 'string'
    ? ''
    : props.payersText({ ...paid, currency: purchase.currency as CasaPurchase['currency'] })
})

const itemNames = computed(() =>
  review.value
    ? itemsText(listBought.value)
    : purchase.items
        .map((row) => row.name.trim())
        .filter(Boolean)
        .join(', '),
)

async function submitPurchase(): Promise<void> {
  if (purchaseBusy.value) return
  // Antes de qualquer espera: o segundo clique enviaria de novo e fecharia a compra seguinte.
  purchaseBusy.value = true
  try {
    if (!(await goTo(LAST))) return
    const blocked = await listProblem()
    if (blocked) {
      formError.value = blocked
      return
    }
    const input = buildPurchaseInput()
    if (typeof input === 'string') {
      formError.value = input
      return
    }
    sentItemIds = input.shoppingItemIds ?? null
    const saved = await casa.savePurchase(input)
    if (!isSamePurchase(input, saved)) {
      // A tentativa anterior tinha sido gravada e o formulário mudou depois dela.
      if (review.value) {
        // Os itens já saíram da lista: registrar de novo não faz sentido.
        formError.value = `A compra "${saved.description}" já foi registrada na tentativa anterior, sem as mudanças feitas depois. Cancele e corrija em Compras.`
        return
      }
      purchaseId = crypto.randomUUID()
      formError.value = `A compra "${saved.description}" já foi registrada na tentativa anterior, sem as mudanças feitas depois. Confira em Compras. Se esta for outra compra, registre de novo.`
      return
    }
    open.value = false
    emit('saved', saved, editing.value !== null)
  } catch (error) {
    if (review.value && error instanceof CasaApiError && error.code === 'casa.list_changed') {
      reviewList(review.value.list)
      await goTo(0)
    }
    formError.value =
      error instanceof CasaApiError ? error.message : 'Não foi possível registrar agora.'
  } finally {
    purchaseBusy.value = false
  }
}

function submit(): void {
  if (step.value < LAST) void goTo(step.value + 1)
  else void submitPurchase()
}

defineExpose({ start, open, editing })
</script>

<template>
  <section v-if="open" aria-labelledby="casa-compra" :class="sectionClass" class="space-y-5">
    <h2 id="casa-compra" :class="sectionTitleClass">
      {{
        editing
          ? `Editar compra: ${editing.description}`
          : review
            ? `Concluir compra: ${review.list.name}`
            : 'Nova compra'
      }}
    </h2>
    <p v-if="!isOnline" role="status" class="rounded-lg bg-muted p-3 text-sm">
      <template v-if="review">{{ OFFLINE_LIST }}</template>
      <template v-else>
        Sem internet: dá para preencher, mas a compra só é salva quando a conexão voltar. Fique
        nesta tela até lá.
      </template>
    </p>
    <p v-if="editing && stockedIds.has(editing.id)" class="text-sm text-muted-foreground">
      Esta compra já entrou no estoque. As quantidades de lá não mudam com a edição.
    </p>
    <nav aria-label="Etapas da compra">
      <ol class="grid grid-cols-4 gap-2">
        <li v-for="(label, index) in STEPS" :key="label">
          <button
            type="button"
            class="flex min-h-11 w-full flex-col gap-1.5 rounded-md pt-1 text-left text-xs text-muted-foreground aria-[current=step]:font-semibold aria-[current=step]:text-foreground sm:text-sm"
            :aria-current="index === step ? 'step' : undefined"
            :aria-label="`Etapa ${index + 1}: ${label}`"
            :disabled="purchaseBusy || receiptBusy"
            @click="goTo(index)"
          >
            <span
              class="h-1 w-full rounded-full"
              :class="index <= step ? 'bg-primary' : 'bg-muted'"
              aria-hidden="true"
            ></span>
            {{ label }}
          </button>
        </li>
      </ol>
    </nav>
    <form class="space-y-5" @submit.prevent="submit">
      <h3 id="casa-etapa" tabindex="-1" class="font-medium outline-none">
        Etapa {{ step + 1 }} de {{ STEPS.length }}: {{ STEPS[step] }}
      </h3>
      <p v-if="message" role="status" class="text-sm text-muted-foreground">{{ message }}</p>

      <!-- Escondida, e não retirada: o arquivo do recibo continua escolhido ao voltar. -->
      <div v-show="step === 0" class="space-y-5">
        <template v-if="review">
          <section
            v-for="{ id, title, items } in [
              { id: 'casa-conferencia-sim', title: 'Comprado', items: listBought },
              { id: 'casa-conferencia-nao', title: 'Não comprado', items: listMissing },
            ]"
            :key="id"
            :aria-labelledby="id"
            class="space-y-1"
          >
            <h4 :id="id" class="text-sm font-medium">{{ title }} ({{ items.length }})</h4>
            <ul v-if="items.length" class="list-disc pl-5 text-sm">
              <li v-for="item in items" :key="item.id" class="wrap-anywhere">
                {{ itemsText([item]) }}
              </li>
            </ul>
            <p v-else class="text-sm text-muted-foreground">Nenhum item.</p>
          </section>
          <p class="text-sm text-muted-foreground">
            Os comprados saem da lista ao registrar. Os outros continuam nela.
          </p>
          <div class="space-y-1">
            <label for="casa-lista-total" class="text-sm font-medium">Total da nota</label>
            <input
              id="casa-lista-total"
              v-model="purchase.items[0]!.price"
              inputmode="decimal"
              autocomplete="off"
              :class="fieldClass"
              class="w-44"
            />
          </div>
        </template>
        <div class="flex flex-wrap items-end gap-3">
          <div class="space-y-1">
            <label for="casa-compra-descricao" class="text-sm font-medium">Descrição</label>
            <input
              id="casa-compra-descricao"
              v-model="purchase.description"
              :class="fieldClass"
              class="w-64"
              maxlength="120"
            />
          </div>
          <div class="space-y-1">
            <label for="casa-compra-categoria" class="text-sm font-medium"
              >Categoria (opcional)</label
            >
            <select
              id="casa-compra-categoria"
              v-model="purchase.category"
              :class="fieldClass"
              class="w-52"
            >
              <option value="">Sem categoria</option>
              <option v-for="kind in CASA_CATEGORIES" :key="kind" :value="kind">
                {{ CATEGORY_LABEL[kind] }}
              </option>
            </select>
          </div>
          <div class="space-y-1">
            <label for="casa-compra-data" class="text-sm font-medium">Data</label>
            <input
              id="casa-compra-data"
              v-model="purchase.date"
              type="date"
              :class="fieldClass"
              class="w-44"
            />
          </div>
          <div class="space-y-1">
            <label for="casa-compra-moeda" class="text-sm font-medium">Moeda</label>
            <select
              id="casa-compra-moeda"
              v-model="purchase.currency"
              :class="fieldClass"
              class="w-28"
            >
              <option v-for="code in currencies" :key="code" :value="code">{{ code }}</option>
            </select>
          </div>
        </div>

        <fieldset v-if="!editing && !review" class="space-y-2">
          <legend class="text-sm font-medium">Foto do recibo (opcional)</legend>
          <p class="text-xs text-muted-foreground">
            A foto é enviada só para leitura e não fica guardada no LifeOS. Os itens lidos entram
            como rascunho e substituem a lista de itens abaixo.
          </p>
          <div class="flex flex-wrap items-end gap-3">
            <div class="space-y-1">
              <label for="casa-recibo-arquivo" class="text-sm font-medium">Arquivo</label>
              <input
                id="casa-recibo-arquivo"
                type="file"
                accept="image/jpeg,image/png"
                :class="fieldClass"
                @change="onReceiptFile"
              />
            </div>
            <label class="flex items-center gap-2 text-sm">
              <input v-model="receiptConsent" type="checkbox" />
              Autorizo enviar esta foto para leitura
            </label>
            <Button
              variant="outline"
              size="sm"
              :busy="receiptBusy"
              :disabled="!receiptFile || !receiptConsent"
              @click="readReceiptPhoto"
            >
              {{ receiptBusy ? 'Lendo…' : 'Ler recibo' }}
            </Button>
          </div>
          <ul
            v-if="receiptWarnings.length"
            class="list-disc space-y-1 pl-5 text-sm text-muted-foreground"
          >
            <li v-for="warning in receiptWarnings" :key="warning">{{ warning }}</li>
          </ul>
        </fieldset>

        <fieldset v-if="!review" class="space-y-2">
          <legend class="text-sm font-medium">Itens</legend>
          <div
            v-for="(row, index) in purchase.items"
            :key="index"
            class="flex flex-wrap items-end gap-2"
          >
            <div class="space-y-1">
              <label :for="`casa-item-${index}-nome`" class="text-xs text-muted-foreground"
                >Nome</label
              >
              <input
                :id="`casa-item-${index}-nome`"
                v-model="row.name"
                :class="fieldClass"
                class="w-48"
                maxlength="120"
              />
            </div>
            <div class="space-y-1">
              <label :for="`casa-item-${index}-preco`" class="text-xs text-muted-foreground"
                >Preço unitário</label
              >
              <input
                :id="`casa-item-${index}-preco`"
                v-model="row.price"
                inputmode="decimal"
                :class="fieldClass"
                class="w-28"
              />
            </div>
            <div class="space-y-1">
              <label :for="`casa-item-${index}-qtd`" class="text-xs text-muted-foreground"
                >Qtd.</label
              >
              <input
                :id="`casa-item-${index}-qtd`"
                v-model="row.qty"
                inputmode="decimal"
                :class="fieldClass"
                class="w-20"
              />
            </div>
            <div class="space-y-1">
              <label :for="`casa-item-${index}-desconto`" class="text-xs text-muted-foreground"
                >Desconto</label
              >
              <input
                :id="`casa-item-${index}-desconto`"
                v-model="row.discount"
                :disabled="row.refund"
                inputmode="decimal"
                :class="fieldClass"
                class="w-28"
              />
            </div>
            <label class="flex h-10 items-center gap-2 text-sm">
              <input
                v-model="row.refund"
                type="checkbox"
                :aria-label="`Item ${index + 1} é devolução`"
              />
              Devolução
            </label>
            <Button
              variant="ghost"
              size="sm"
              :disabled="purchase.items.length < 2"
              @click="removeRow(index)"
            >
              Remover item {{ index + 1 }}
            </Button>
          </div>
          <Button
            variant="outline"
            size="sm"
            :disabled="purchase.items.length >= CASA_MAX_ITEMS"
            @click="addRow"
          >
            Adicionar item
          </Button>
          <p v-if="purchase.items.some((row) => row.refund)" class="text-xs text-muted-foreground">
            A devolução diminui o que cada pessoa deve. Em "Quem pagou", escolha quem recebeu o
            dinheiro de volta.
          </p>
        </fieldset>

        <fieldset v-if="!review" class="space-y-2">
          <legend class="text-sm font-medium">Taxas e desconto da compra (opcional)</legend>
          <div class="flex flex-wrap gap-3">
            <div v-for="(label, key) in EXTRA_LABEL" :key="key" class="space-y-1">
              <label :for="`casa-extra-${key}`" class="text-xs text-muted-foreground">{{
                label
              }}</label>
              <input
                :id="`casa-extra-${key}`"
                v-model="purchase.extras[key]"
                inputmode="decimal"
                :class="fieldClass"
                class="w-32"
              />
            </div>
          </div>
        </fieldset>
      </div>

      <div v-if="step === 1" class="space-y-4">
        <div class="flex flex-wrap items-end gap-3">
          <div v-if="!purchase.manyPayers" class="space-y-1">
            <label for="casa-compra-pagador" class="text-sm font-medium">Quem pagou</label>
            <select
              id="casa-compra-pagador"
              v-model="purchase.payerId"
              :class="fieldClass"
              class="w-48"
            >
              <option v-for="person in formPeople" :key="person.id" :value="person.id">
                {{ person.name }}
              </option>
            </select>
          </div>
          <label v-if="formPeople.length > 1" class="flex h-10 items-center gap-2 text-sm">
            <input v-model="purchase.manyPayers" type="checkbox" />
            Mais de uma pessoa pagou
          </label>
        </div>
        <fieldset v-if="purchase.manyPayers" class="space-y-2">
          <legend class="text-sm font-medium">Quanto cada um pagou</legend>
          <div class="flex flex-wrap gap-3">
            <div v-for="person in formPeople" :key="person.id" class="space-y-1">
              <label :for="`casa-pago-${person.id}`" class="text-xs text-muted-foreground"
                >Pago por {{ person.name }}</label
              >
              <input
                :id="`casa-pago-${person.id}`"
                v-model="purchase.paid[person.id]"
                inputmode="decimal"
                :class="fieldClass"
                class="w-32"
              />
            </div>
          </div>
        </fieldset>
      </div>

      <div v-if="step === 2" class="space-y-5">
        <fieldset class="space-y-2">
          <legend class="text-sm font-medium">Quem divide</legend>
          <div v-if="splitGroups.length || purchase.groupId" class="space-y-1">
            <label for="casa-compra-grupo" class="text-sm font-medium">Dividir entre</label>
            <select
              id="casa-compra-grupo"
              :value="purchase.groupId"
              :class="fieldClass"
              class="w-64"
              @change="chooseGroup(($event.target as HTMLSelectElement).value)"
            >
              <option value="">Casa toda ou pessoas marcadas</option>
              <option
                v-if="purchase.groupId && !splitGroups.some(({ id }) => id === purchase.groupId)"
                :value="purchase.groupId"
              >
                {{ groupNames.get(purchase.groupId) ?? 'Grupo removido' }}
              </option>
              <option v-for="group in splitGroups" :key="group.id" :value="group.id">
                {{ group.name }}
              </option>
            </select>
          </div>
          <div class="flex flex-wrap gap-4">
            <label
              v-for="person in formPeople"
              :key="person.id"
              class="flex items-center gap-2 text-sm"
            >
              <input
                type="checkbox"
                :checked="purchase.participantIds.includes(person.id)"
                @change="toggleParticipant(person.id, ($event.target as HTMLInputElement).checked)"
              />
              {{ person.name }}
            </label>
          </div>
          <div class="space-y-1">
            <label for="casa-metodo" class="text-sm font-medium">Forma de divisão</label>
            <select id="casa-metodo" v-model="method" :class="fieldClass" class="w-64">
              <option v-for="(label, key) in METHOD_LABEL" :key="key" :value="key">
                {{ label }}
              </option>
              <option v-if="!review" value="items">Item por item</option>
            </select>
          </div>
          <CasaSplitFields
            v-if="!purchase.byItem"
            v-model="purchase.split"
            id-prefix="casa"
            :people="splitPeople"
          />
          <template v-for="(row, index) in purchase.items" v-else :key="index">
            <fieldset v-if="row.name.trim()" class="space-y-2 rounded-md border border-border p-3">
              <legend class="px-1 text-sm font-medium">{{ row.name }}</legend>
              <p v-if="rowTotals.has(row)" class="text-xs text-muted-foreground">
                Total do item: {{ rowTotals.get(row) }}
              </p>
              <div class="flex flex-wrap gap-4">
                <label
                  v-for="person in splitPeople"
                  :key="person.id"
                  class="flex items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    :checked="!row.excluded.includes(person.id)"
                    @change="
                      toggleRowPerson(row, person.id, ($event.target as HTMLInputElement).checked)
                    "
                  />
                  {{ person.name }}
                </label>
              </div>
              <div class="space-y-1">
                <label :for="`casa-item-${index}-metodo`" class="text-xs text-muted-foreground"
                  >Forma de divisão</label
                >
                <select
                  :id="`casa-item-${index}-metodo`"
                  v-model="row.split.method"
                  :class="fieldClass"
                  class="w-64"
                >
                  <option v-for="(label, key) in METHOD_LABEL" :key="key" :value="key">
                    {{ label }}
                  </option>
                </select>
              </div>
              <CasaSplitFields
                v-model="row.split"
                :id-prefix="`casa-item-${index}`"
                :people="rowPeople(row)"
              />
            </fieldset>
          </template>
        </fieldset>
      </div>

      <dl v-if="step === LAST" class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt class="text-muted-foreground">Compra</dt>
        <dd class="min-w-0 break-words">
          {{ purchase.description
          }}<template v-if="purchase.category"> · {{ CATEGORY_LABEL[purchase.category] }}</template>
        </dd>
        <dt class="text-muted-foreground">Data</dt>
        <dd>{{ purchase.date.split('-').reverse().join('/') }}</dd>
        <dt class="text-muted-foreground">Itens</dt>
        <dd class="min-w-0 break-words">{{ itemNames }}</dd>
        <dt class="text-muted-foreground">Quem pagou</dt>
        <dd>{{ paidText }}</dd>
      </dl>

      <section v-if="step >= 2 && preview" aria-labelledby="casa-previa" class="max-w-md space-y-2">
        <h3 id="casa-previa" class="text-sm font-medium">Quanto fica para cada um</h3>
        <CasaShares :purchase="preview" :name-of="nameOf" :locale="locale" />
      </section>

      <p v-if="totalText" class="flex max-w-md justify-between gap-3 border-t border-border pt-3">
        <span class="text-sm text-muted-foreground">Total da compra</span>
        <span class="font-semibold tabular-nums">{{ totalText }}</span>
      </p>
      <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
      <div class="flex flex-wrap gap-2">
        <!-- O segundo clique de um duplo não avança outra etapa nem registra sem revisão. -->
        <Button
          type="submit"
          :busy="purchaseBusy"
          :disabled="receiptBusy"
          @click="$event.detail > 1 && $event.preventDefault()"
        >
          <template v-if="step < LAST">Continuar</template>
          <template v-else-if="editing">{{
            purchaseBusy ? 'Salvando…' : 'Salvar mudanças'
          }}</template>
          <template v-else>{{ purchaseBusy ? 'Registrando…' : 'Registrar compra' }}</template>
        </Button>
        <Button v-if="step > 0" variant="outline" :disabled="purchaseBusy" @click="goTo(step - 1)">
          Voltar
        </Button>
        <Button variant="ghost" class="ml-auto" :disabled="purchaseBusy" @click="dismiss()">
          {{ editing ? 'Cancelar edição' : 'Cancelar' }}
        </Button>
      </div>
    </form>
  </section>
</template>
