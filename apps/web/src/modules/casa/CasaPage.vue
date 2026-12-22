<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import {
  CASA_MAX_ITEMS,
  CASA_MAX_PARTICIPANTS,
  type CasaPerson,
  type CasaPurchase,
  type CasaShoppingItem,
  type SavePurchaseInput,
} from '@lifeos/contracts'
import { useCasaStore } from '@/core/casa/casa.store'
import { CasaApiError } from '@/core/casa/casa.repo'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useAuthStore } from '@/core/auth/auth.store'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { env } from '@/core/config/env'
import { parseAmountToCents } from '@/core/finance/finance.logic'
import { makeThumbnail } from '@/core/attachments/attachment-image'
import {
  RECEIPT_MAX_SIDE,
  fileToBase64,
  receiptFileProblem,
  receiptRowsFromDraft,
} from '@/core/casa/casa.receipt'
import { purchaseToItems } from '@/core/casa/casa.stock'
import { isSamePurchase } from '@/core/casa/casa.retry'
import { todayIn } from '@/core/work/work.logic'
import { formatMoney } from '@/shared/lib/format'
import CasaGroups from './CasaGroups.vue'
import CasaStock from './CasaStock.vue'
import CasaStockReview from './CasaStockReview.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import { buttonVariants } from '@/shared/ui/button.variants'
import { fieldClass } from '@/shared/ui/field.variants'

const casa = useCasaStore()
const spaces = useSpacesStore()
const auth = useAuthStore()
const preferences = usePreferencesStore()

const CURRENCIES = ['EUR', 'BRL', 'USD'] as const
const METHOD_LABEL = {
  equal: 'Igual para todos',
  percentage: 'Percentual',
  fixed: 'Valor fixo por pessoa',
} as const
type Method = keyof typeof METHOD_LABEL

const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)
const uid = computed(() => auth.user?.uid ?? '')
// Sem espaço carregado, escrever falharia: as ações ficam desligadas até o espaço chegar.
const ready = computed(() => casa.workspaceId !== null)
const message = ref('')
const formError = ref('')

interface SubTab {
  id: string
  label: string
}
interface TabDef {
  id: string
  label: string
  subs?: SubTab[]
}
const TABS: TabDef[] = [
  { id: 'pessoas', label: 'Pessoas' },
  {
    id: 'compras',
    label: 'Compras',
    subs: [
      { id: 'lista', label: 'Lista de compras' },
      { id: 'nova', label: 'Nova compra' },
    ],
  },
  { id: 'estoque', label: 'Estoque' },
  {
    id: 'acertos',
    label: 'Acertos',
    subs: [
      { id: 'saldos', label: 'Saldos' },
      { id: 'historico', label: 'Histórico' },
    ],
  },
]
const tab = ref('pessoas')
const sub = ref('')
const currentTab = computed(() => TABS.find((t) => t.id === tab.value) ?? TABS[0]!)

function selectTab(id: string): void {
  stockPurchase.value = null
  tab.value = id
  sub.value = TABS.find((t) => t.id === id)?.subs?.[0]?.id ?? ''
}

function tabClass(active: boolean): string {
  return active
    ? 'border-primary text-foreground font-medium'
    : 'border-transparent text-muted-foreground hover:text-foreground'
}

// Ligação ao espaço ativo: trocar de espaço reabre as assinaturas; sair encerra tudo.
watch(
  () => spaces.activeSpace?.id ?? null,
  (id) => {
    if (id) casa.start(id)
    else casa.stop()
  },
  { immediate: true },
)
onUnmounted(() => casa.stop())

function money(cents: number, currency: string): string {
  return formatMoney(cents, currency, preferences.prefs.locale)
}

function nameOf(personId: string): string {
  return casa.peopleById.get(personId)?.name ?? 'Pessoa removida'
}

function balanceText(cents: number, currency: string): string {
  if (cents === 0) return 'em dia'
  return cents > 0 ? `a receber ${money(cents, currency)}` : `a pagar ${money(-cents, currency)}`
}

// ---------- Pessoas ----------

const newPersonName = ref('')
const listBusy = ref(false)
async function addPerson(): Promise<void> {
  const name = newPersonName.value.trim()
  if (!name || listBusy.value) return
  listBusy.value = true
  try {
    await casa.addPerson(name, uid.value)
    newPersonName.value = ''
    message.value = `${name} foi adicionada.`
  } catch {
    message.value = 'Não foi possível adicionar agora. Tente de novo.'
  } finally {
    listBusy.value = false
  }
}

async function togglePerson(person: CasaPerson): Promise<void> {
  try {
    await casa.setPersonActive(person, !person.active, uid.value)
    message.value = person.active ? `${person.name} foi desativada.` : `${person.name} voltou.`
  } catch {
    message.value = 'Não foi possível atualizar a pessoa. Tente de novo.'
  }
}

// Vínculo com a conta (ADR-089): o dono vincula a própria conta; os demais, aceitando um convite.
const isOwner = computed(() => spaces.activeSpace?.role === 'owner')
const canLink = computed(() => isOwner.value && spaces.activeSpace?.type === 'shared')
const linkByPerson = computed(() => new Map(casa.links?.map((link) => [link.personId, link])))
const iAmLinked = computed(() => casa.links?.some((link) => link.uid === uid.value) ?? false)
const linkBusy = ref<string | null>(null)

async function changeLink(person: CasaPerson, action: 'link' | 'unlink'): Promise<void> {
  if (
    action === 'unlink' &&
    !window.confirm(
      `Desfazer o vínculo de ${person.name} com a conta? Compras, saldos e acertos não mudam.`,
    )
  ) {
    return
  }
  linkBusy.value = person.id
  message.value = ''
  try {
    if (action === 'link') await casa.linkMe(person)
    else await casa.unlink(person)
    message.value =
      action === 'link'
        ? `${person.name} agora representa a sua conta.`
        : `Vínculo de ${person.name} desfeito.`
  } catch (error) {
    message.value =
      error instanceof CasaApiError ? error.message : 'Não foi possível concluir agora.'
  } finally {
    linkBusy.value = null
  }
}

// ---------- Lista de compras ----------

const newItemName = ref('')
const newItemQty = ref('')
async function addItem(): Promise<void> {
  const name = newItemName.value.trim()
  if (!name || listBusy.value) return
  listBusy.value = true
  try {
    await casa.addShoppingItem(name, newItemQty.value, uid.value)
    newItemName.value = ''
    newItemQty.value = ''
  } catch {
    message.value = 'Não foi possível adicionar o item. Tente de novo.'
  } finally {
    listBusy.value = false
  }
}

async function setItemState(
  item: CasaShoppingItem,
  state: CasaShoppingItem['state'],
): Promise<void> {
  try {
    await casa.setShoppingState(item, state, uid.value)
  } catch {
    message.value = 'Não foi possível atualizar o item. Tente de novo.'
  }
}

// ---------- Nova compra ----------

interface ItemRow {
  name: string
  price: string
  qty: string
  discount: string
}

const purchase = reactive({
  description: '',
  date: '',
  currency: '',
  payerId: '',
  method: 'equal' as Method,
  participantIds: [] as string[],
  /** Casal ou grupo escolhido; vazio quando as pessoas são marcadas uma a uma. */
  groupId: '',
  items: [{ name: '', price: '', qty: '1', discount: '' }] as ItemRow[],
  /** Texto digitado por pessoa: porcentagem (método percentual) ou valor (método fixo). */
  weights: {} as Record<string, string>,
})

const participantsOrder = computed(() => casa.activePeople.map((person) => person.id))
/** Pessoas que o formulário já conhece: quem entra depois começa marcado para dividir. */
let knownPeople = new Set<string>()
/** Um id por compra, não por clique: assim o servidor reconhece a nova tentativa e não duplica. */
let purchaseId = crypto.randomUUID()
const purchaseBusy = ref(false)

function resetPurchase(): void {
  const currency = preferences.prefs.currency
  purchaseId = crypto.randomUUID()
  purchase.description = ''
  purchase.date = todayIn(timeZone.value, new Date())
  purchase.currency = (CURRENCIES as readonly string[]).includes(currency) ? currency : 'EUR'
  purchase.payerId = participantsOrder.value[0] ?? ''
  purchase.method = 'equal'
  purchase.participantIds = [...participantsOrder.value]
  purchase.groupId = ''
  purchase.items = [{ name: '', price: '', qty: '1', discount: '' }]
  purchase.weights = {}
  knownPeople = new Set(participantsOrder.value)
}

resetPurchase()
watch(participantsOrder, (active) => {
  if (!purchase.payerId) {
    resetPurchase()
    return
  }
  for (const id of active) {
    if (!knownPeople.has(id)) {
      knownPeople.add(id)
      if (!purchase.groupId) purchase.participantIds.push(id)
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
      memberIds: participantsOrder.value.filter((id) => group.memberIds.includes(id)),
    }))
    .filter((group) => group.memberIds.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
)
const groupNames = computed(() => new Map(casa.groups?.map((group) => [group.id, group.name])))

function chooseGroup(id: string): void {
  purchase.groupId = id
  purchase.participantIds = [
    ...(splitGroups.value.find((group) => group.id === id)?.memberIds ?? participantsOrder.value),
  ]
}

// O grupo escolhido pode mudar em outro aparelho enquanto a compra é preenchida.
watch(splitGroups, (groups) => {
  if (!purchase.groupId) return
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
    purchase.items.push({ name: '', price: '', qty: '1', discount: '' })
  }
}

function removeRow(index: number): void {
  if (purchase.items.length > 1) purchase.items.splice(index, 1)
}

/** Porcentagem digitada ("33,33") vira pontos básicos inteiros (3333). */
function percentToBps(text: string): number | null {
  const value = Number(text.trim().replace(',', '.'))
  if (!Number.isFinite(value) || value < 0) return null
  return Math.round(value * 100)
}

function buildPurchaseInput(): SavePurchaseInput | string {
  const description = purchase.description.trim()
  if (!description) return 'Informe uma descrição para a compra.'
  if (!purchase.payerId) return 'Escolha quem pagou.'
  if (purchase.participantIds.length === 0) return 'Escolha pelo menos uma pessoa para dividir.'
  if (purchase.participantIds.length > CASA_MAX_PARTICIPANTS) return 'Participantes demais.'

  const items = []
  for (const row of purchase.items) {
    if (!row.name.trim()) continue
    const unit = parseAmountToCents(row.price)
    if (unit === null || unit < 0) return `Preço inválido em "${row.name.trim()}".`
    const qty = Number(row.qty.replace(',', '.'))
    if (!Number.isInteger(qty) || qty < 1) return `Quantidade inválida em "${row.name.trim()}".`
    const discount = row.discount.trim() === '' ? 0 : parseAmountToCents(row.discount)
    if (discount === null || discount < 0) return `Desconto inválido em "${row.name.trim()}".`
    items.push({ name: row.name.trim(), unitCents: unit, qty, discountCents: discount })
  }
  if (items.length === 0) return 'Adicione pelo menos um item com nome e preço.'

  let split: SavePurchaseInput['split']
  if (purchase.method === 'equal') {
    split = { method: 'equal' }
  } else if (purchase.method === 'percentage') {
    const bps: Record<string, number> = {}
    for (const id of purchase.participantIds) {
      const value = percentToBps(purchase.weights[id] ?? '')
      if (value === null) return `Percentual inválido para ${nameOf(id)}.`
      bps[id] = value
    }
    split = { method: 'percentage', bps }
  } else {
    const cents: Record<string, number> = {}
    for (const id of purchase.participantIds) {
      const value = parseAmountToCents(purchase.weights[id] ?? '')
      if (value === null || value < 0) return `Valor inválido para ${nameOf(id)}.`
      cents[id] = value
    }
    split = { method: 'fixed', cents }
  }

  return {
    workspaceId: casa.workspaceId ?? '',
    purchaseId,
    date: purchase.date,
    description,
    currency: purchase.currency,
    items,
    payerId: purchase.payerId,
    participantIds: [...purchase.participantIds],
    ...(purchase.groupId ? { groupId: purchase.groupId } : {}),
    split,
  }
}

async function submitPurchase(): Promise<void> {
  if (purchaseBusy.value) return
  formError.value = ''
  const input = buildPurchaseInput()
  if (typeof input === 'string') {
    formError.value = input
    return
  }
  purchaseBusy.value = true
  try {
    const saved = await casa.savePurchase(input)
    if (!isSamePurchase(input, saved)) {
      // A tentativa anterior tinha sido gravada e o formulário mudou depois dela.
      purchaseId = crypto.randomUUID()
      formError.value = `A compra "${saved.description}" já foi registrada na tentativa anterior, sem as mudanças feitas depois. Confira no Histórico. Se esta for outra compra, registre de novo.`
      return
    }
    message.value = 'Compra registrada.'
    resetPurchase()
    if (canStock(saved.id)) stockPurchase.value = saved
  } catch (error) {
    formError.value =
      error instanceof CasaApiError ? error.message : 'Não foi possível registrar agora.'
  } finally {
    purchaseBusy.value = false
  }
}

// ---------- Compra no estoque: só depois de confirmar, uma vez por compra ----------

const stockPurchase = ref<CasaPurchase | null>(null)
const stockedIds = computed(() => new Set(casa.stockEntries?.map((entry) => entry.id)))

/** Sem saber o que já entrou, não oferece: somaria duas vezes. */
function canStock(purchaseId: string): boolean {
  return casa.products !== null && casa.stockEntries !== null && !stockedIds.value.has(purchaseId)
}

function stocked(count: number): void {
  message.value = count === 1 ? '1 item entrou no estoque.' : `${count} itens entraram no estoque.`
  stockPurchase.value = null
}

// ---------- Recibo (leitura assistida; o rascunho só entra no formulário) ----------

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
  try {
    const draft = await casa.readReceipt({
      workspaceId: casa.workspaceId,
      imageBase64: await fileToBase64(await makeThumbnail(file, RECEIPT_MAX_SIDE)),
      mimeType: 'image/jpeg',
      consent: true,
    })
    const rows = receiptRowsFromDraft(draft)
    purchase.items = rows.length ? rows : [{ name: '', price: '', qty: '1', discount: '' }]
    receiptWarnings.value = [
      ...(draft.totalCents === null
        ? []
        : [
            `Total lido: ${money(draft.totalCents, purchase.currency)}. Confira se bate com os itens.`,
          ]),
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

const weightsNeeded = computed(() => purchase.method !== 'equal')
const weightLabel = computed(() => (purchase.method === 'percentage' ? 'Percentual' : 'Valor'))

// ---------- Acertos ----------

const settleBusy = ref(false)
const settlementIds = new Map<string, string>()

/** Repete o id do mesmo acerto até ele aparecer nos dados: antes disso, clicar de novo é repetição. */
function settlementIdFor(key: string): string {
  const pending = settlementIds.get(key)
  if (pending && !casa.settlements.some((entry) => entry.id === pending)) return pending
  const id = crypto.randomUUID()
  settlementIds.set(key, id)
  return id
}

async function settle(
  currency: string,
  fromId: string,
  toId: string,
  cents: number,
): Promise<void> {
  if (settleBusy.value) return
  settleBusy.value = true
  try {
    await casa.saveSettlement({
      workspaceId: casa.workspaceId ?? '',
      settlementId: settlementIdFor([casa.workspaceId, currency, fromId, toId, cents].join('|')),
      date: todayIn(timeZone.value, new Date()),
      currency,
      fromId,
      toId,
      cents,
    })
    message.value = `Acerto de ${money(cents, currency)} registrado.`
  } catch (error) {
    message.value =
      error instanceof CasaApiError ? error.message : 'Não foi possível registrar o acerto.'
  } finally {
    settleBusy.value = false
  }
}

const balanceCurrencies = computed(() => Object.keys(casa.balances))
const historyPurchases = computed(() =>
  [...casa.purchases].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
)
const historySettlements = computed(() =>
  [...casa.settlements].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
)
</script>

<template>
  <div class="space-y-8">
    <PageHeader
      title="Casa"
      description="Pessoas, lista de compras, divisão de despesas e acertos do espaço."
    />

    <p v-if="casa.error" role="alert" class="text-sm text-destructive">{{ casa.error }}</p>
    <p v-if="!ready || casa.loading" role="status" class="text-sm text-muted-foreground">
      Carregando a Casa…
    </p>
    <p v-if="message" role="status" class="text-sm text-muted-foreground">{{ message }}</p>

    <nav aria-label="Seções da Casa" class="space-y-2">
      <div role="tablist" aria-label="Seções" class="flex flex-wrap gap-1 border-b border-border">
        <button
          v-for="item in TABS"
          :key="item.id"
          type="button"
          role="tab"
          :aria-selected="tab === item.id"
          :class="[
            '-mb-px border-b-2 px-3 py-2 text-sm transition-colors',
            tabClass(tab === item.id),
          ]"
          @click="selectTab(item.id)"
        >
          {{ item.label }}
        </button>
      </div>
      <div
        v-if="currentTab.subs"
        role="tablist"
        aria-label="Subseções"
        class="flex flex-wrap gap-1 pl-1"
      >
        <button
          v-for="item in currentTab.subs"
          :key="item.id"
          type="button"
          role="tab"
          :aria-selected="sub === item.id"
          :class="[
            'rounded-md px-3 py-1 text-sm transition-colors',
            sub === item.id
              ? 'bg-muted text-foreground font-medium'
              : 'text-muted-foreground hover:text-foreground',
          ]"
          @click="sub = item.id"
        >
          {{ item.label }}
        </button>
      </div>
    </nav>

    <section
      v-if="tab === 'pessoas'"
      aria-labelledby="casa-pessoas"
      class="space-y-3 rounded-lg border border-border bg-card p-5"
    >
      <h2 id="casa-pessoas" class="text-base font-semibold">Pessoas</h2>
      <form class="flex flex-wrap items-end gap-3" @submit.prevent="addPerson">
        <div class="space-y-1">
          <label for="casa-nova-pessoa" class="text-sm font-medium">Nome</label>
          <input
            id="casa-nova-pessoa"
            v-model="newPersonName"
            :class="fieldClass"
            class="w-56"
            maxlength="60"
          />
        </div>
        <Button type="submit" :busy="listBusy" :disabled="!ready || !newPersonName.trim()"
          >Adicionar pessoa</Button
        >
      </form>
      <ul v-if="casa.people.length" class="divide-y divide-border text-sm">
        <li
          v-for="person in casa.people"
          :key="person.id"
          class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2"
        >
          <span class="flex min-w-0 flex-wrap items-center gap-2">
            <span :class="person.active ? '' : 'text-muted-foreground line-through'">{{
              person.name
            }}</span>
            <span
              v-if="linkByPerson.has(person.id)"
              class="rounded-sm bg-accent px-1.5 text-xs text-accent-foreground"
            >
              {{ linkByPerson.get(person.id)?.uid === uid ? 'Você' : 'Conta vinculada' }}
            </span>
          </span>
          <span class="flex flex-wrap gap-1">
            <Button
              v-if="
                linkByPerson.has(person.id) && (isOwner || linkByPerson.get(person.id)?.uid === uid)
              "
              variant="ghost"
              size="sm"
              :busy="linkBusy === person.id"
              @click="changeLink(person, 'unlink')"
            >
              Desfazer vínculo de {{ person.name }}
            </Button>
            <template v-else-if="canLink && casa.links && person.active">
              <Button
                v-if="!iAmLinked"
                variant="ghost"
                size="sm"
                :aria-label="`Sou eu: vincular minha conta a ${person.name}`"
                :busy="linkBusy === person.id"
                @click="changeLink(person, 'link')"
              >
                Sou eu
              </Button>
              <RouterLink
                :to="{ path: '/espacos', query: { pessoa: person.id } }"
                :class="buttonVariants({ variant: 'ghost', size: 'sm' })"
              >
                Convidar {{ person.name }}
              </RouterLink>
            </template>
            <Button variant="ghost" size="sm" @click="togglePerson(person)">
              {{ person.active ? 'Desativar' : 'Reativar' }} {{ person.name }}
            </Button>
          </span>
        </li>
      </ul>
      <p v-else class="text-sm text-muted-foreground">Nenhuma pessoa cadastrada ainda.</p>
    </section>

    <CasaStockReview
      v-if="stockPurchase"
      :key="stockPurchase.id"
      :title="`Pôr no estoque: ${stockPurchase.description}`"
      :items="purchaseToItems(stockPurchase.items)"
      mode="add"
      :uid="uid"
      :purchase-id="stockPurchase.id"
      @done="stocked"
      @cancel="stockPurchase = null"
    />

    <CasaStock
      v-if="tab === 'estoque' && ready && !casa.loading"
      :uid="uid"
      :locale="preferences.prefs.locale"
    />

    <CasaGroups v-if="tab === 'pessoas' && ready && !casa.loading" :uid="uid" />

    <section
      v-if="tab === 'compras' && sub === 'lista'"
      aria-labelledby="casa-lista"
      class="space-y-3 rounded-lg border border-border bg-card p-5"
    >
      <h2 id="casa-lista" class="text-base font-semibold">Lista de compras</h2>
      <form class="flex flex-wrap items-end gap-3" @submit.prevent="addItem">
        <div class="space-y-1">
          <label for="casa-item-nome" class="text-sm font-medium">Item</label>
          <input
            id="casa-item-nome"
            v-model="newItemName"
            :class="fieldClass"
            class="w-56"
            maxlength="120"
          />
        </div>
        <div class="space-y-1">
          <label for="casa-item-qtd" class="text-sm font-medium">Quantidade</label>
          <input
            id="casa-item-qtd"
            v-model="newItemQty"
            :class="fieldClass"
            class="w-32"
            maxlength="40"
          />
        </div>
        <Button type="submit" :busy="listBusy" :disabled="!ready || !newItemName.trim()"
          >Adicionar à lista</Button
        >
      </form>
      <ul v-if="casa.openShopping.length" class="divide-y divide-border text-sm">
        <li
          v-for="item in casa.openShopping"
          :key="item.id"
          class="flex flex-wrap items-center justify-between gap-3 py-2"
        >
          <span :class="item.state === 'bought' ? 'text-muted-foreground line-through' : ''">
            {{ item.name
            }}<span v-if="item.qty" class="text-muted-foreground"> — {{ item.qty }}</span>
          </span>
          <span class="flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              :aria-label="`${item.state === 'bought' ? 'Voltar' : 'Marcar'} ${item.name} ${item.state === 'bought' ? 'para a lista' : 'como comprado'}`"
              @click="setItemState(item, item.state === 'bought' ? 'to_buy' : 'bought')"
            >
              {{ item.state === 'bought' ? 'Voltar à lista' : 'Comprado' }}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              :aria-label="`Remover ${item.name} da lista`"
              @click="setItemState(item, 'removed')"
            >
              Remover
            </Button>
          </span>
        </li>
      </ul>
      <p v-else class="text-sm text-muted-foreground">A lista está vazia.</p>
    </section>

    <section
      v-if="tab === 'compras' && sub === 'nova'"
      aria-labelledby="casa-compra"
      class="space-y-4 rounded-lg border border-border bg-card p-5"
    >
      <h2 id="casa-compra" class="text-base font-semibold">Nova compra</h2>
      <p v-if="casa.activePeople.length < 1" class="text-sm text-muted-foreground">
        Cadastre pelo menos uma pessoa para registrar compras.
      </p>
      <form v-else class="space-y-4" @submit.prevent="submitPurchase">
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
              <option v-for="code in CURRENCIES" :key="code" :value="code">{{ code }}</option>
            </select>
          </div>
          <div class="space-y-1">
            <label for="casa-compra-pagador" class="text-sm font-medium">Quem pagou</label>
            <select
              id="casa-compra-pagador"
              v-model="purchase.payerId"
              :class="fieldClass"
              class="w-48"
            >
              <option v-for="person in casa.activePeople" :key="person.id" :value="person.id">
                {{ person.name }}
              </option>
            </select>
          </div>
        </div>

        <fieldset class="space-y-2">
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

        <fieldset class="space-y-2">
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
                inputmode="numeric"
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
                inputmode="decimal"
                :class="fieldClass"
                class="w-28"
              />
            </div>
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
        </fieldset>

        <fieldset class="space-y-2">
          <legend class="text-sm font-medium">Quem divide</legend>
          <div v-if="splitGroups.length" class="space-y-1">
            <label for="casa-compra-grupo" class="text-sm font-medium">Dividir entre</label>
            <select
              id="casa-compra-grupo"
              :value="purchase.groupId"
              :class="fieldClass"
              class="w-64"
              @change="chooseGroup(($event.target as HTMLSelectElement).value)"
            >
              <option value="">Casa toda ou pessoas marcadas</option>
              <option v-for="group in splitGroups" :key="group.id" :value="group.id">
                {{ group.name }}
              </option>
            </select>
          </div>
          <div class="flex flex-wrap gap-4">
            <label
              v-for="person in casa.activePeople"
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
            <select id="casa-metodo" v-model="purchase.method" :class="fieldClass" class="w-64">
              <option v-for="(label, key) in METHOD_LABEL" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </div>
          <div v-if="weightsNeeded" class="flex flex-wrap gap-3">
            <div v-for="id in purchase.participantIds" :key="id" class="space-y-1">
              <label :for="`casa-peso-${id}`" class="text-xs text-muted-foreground"
                >{{ weightLabel }} de {{ nameOf(id) }}</label
              >
              <input
                :id="`casa-peso-${id}`"
                v-model="purchase.weights[id]"
                inputmode="decimal"
                :class="fieldClass"
                class="w-32"
              />
            </div>
          </div>
        </fieldset>

        <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
        <Button type="submit" :busy="purchaseBusy" :disabled="!ready">
          {{ purchaseBusy ? 'Registrando…' : 'Registrar compra' }}
        </Button>
      </form>
    </section>

    <section
      v-if="tab === 'acertos' && sub === 'saldos'"
      aria-labelledby="casa-saldos"
      class="space-y-4 rounded-lg border border-border bg-card p-5"
    >
      <h2 id="casa-saldos" class="text-base font-semibold">Saldos e acertos</h2>
      <p v-if="balanceCurrencies.length === 0" class="text-sm text-muted-foreground">
        Nenhuma compra registrada ainda.
      </p>
      <div v-for="currency in balanceCurrencies" :key="currency" class="space-y-2">
        <h3 class="text-sm font-medium">{{ currency }}</h3>
        <ul class="divide-y divide-border text-sm">
          <li
            v-for="(cents, personId) in casa.balances[currency]"
            :key="personId"
            class="flex items-center justify-between py-2"
          >
            <span>{{ nameOf(String(personId)) }}</span>
            <span :class="cents < 0 ? 'text-destructive' : ''">{{
              balanceText(cents, currency)
            }}</span>
          </li>
        </ul>
        <div v-if="casa.suggested[currency]?.length" class="space-y-2">
          <p class="text-xs text-muted-foreground">
            Acertos sugeridos (o menor número de pagamentos):
          </p>
          <ul class="space-y-2 text-sm">
            <li
              v-for="transfer in casa.suggested[currency]"
              :key="`${transfer.fromId}-${transfer.toId}`"
              class="flex flex-wrap items-center justify-between gap-2"
            >
              <span
                >{{ nameOf(transfer.fromId) }} paga {{ money(transfer.cents, currency) }} a
                {{ nameOf(transfer.toId) }}</span
              >
              <Button
                variant="outline"
                size="sm"
                :busy="settleBusy"
                :aria-label="`Registrar acerto: ${nameOf(transfer.fromId)} paga ${money(transfer.cents, currency)} a ${nameOf(transfer.toId)}`"
                @click="settle(currency, transfer.fromId, transfer.toId, transfer.cents)"
              >
                Registrar acerto
              </Button>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section
      v-if="tab === 'acertos' && sub === 'historico'"
      aria-labelledby="casa-historico"
      class="space-y-3 rounded-lg border border-border bg-card p-5"
    >
      <h2 id="casa-historico" class="text-base font-semibold">Histórico</h2>
      <ul v-if="historyPurchases.length" class="divide-y divide-border text-sm">
        <li
          v-for="entry in historyPurchases"
          :key="entry.id"
          class="flex flex-wrap justify-between gap-2 py-2"
        >
          <span
            >{{ entry.date }} · {{ entry.description }} · pago por {{ nameOf(entry.payerId)
            }}{{
              entry.groupId ? ` · dividido por ${groupNames.get(entry.groupId) ?? 'um grupo'}` : ''
            }}</span
          >
          <span class="flex flex-wrap items-center gap-2">
            <Button
              v-if="canStock(entry.id)"
              variant="ghost"
              size="sm"
              :aria-label="`Pôr ${entry.description} no estoque`"
              @click="stockPurchase = entry"
            >
              Pôr no estoque
            </Button>
            <span class="font-medium">{{ money(entry.totalCents, entry.currency) }}</span>
          </span>
        </li>
      </ul>
      <ul v-if="historySettlements.length" class="divide-y divide-border text-sm">
        <li
          v-for="entry in historySettlements"
          :key="entry.id"
          class="flex flex-wrap justify-between gap-2 py-2"
        >
          <span
            >{{ entry.date }} · acerto: {{ nameOf(entry.fromId) }} pagou a
            {{ nameOf(entry.toId) }}</span
          >
          <span class="font-medium">{{ money(entry.cents, entry.currency) }}</span>
        </li>
      </ul>
      <p
        v-if="!historyPurchases.length && !historySettlements.length"
        class="text-sm text-muted-foreground"
      >
        Nada registrado ainda.
      </p>
    </section>
  </div>
</template>
