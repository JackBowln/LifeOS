<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import {
  CASA_CATEGORIES,
  CASA_MAX_ITEMS,
  CASA_MAX_PARTICIPANTS,
  itemsWithExtras,
  purchaseLines,
  purchaseTotalCents,
  type CasaCategory,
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
import { centsToAmountText } from '@/core/finance/finance.logic'
import { makeThumbnail } from '@/core/attachments/attachment-image'
import {
  RECEIPT_MAX_SIDE,
  fileToBase64,
  receiptFileProblem,
  receiptRowsFromDraft,
} from '@/core/casa/casa.receipt'
import { purchaseToItems } from '@/core/casa/casa.stock'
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
  settlementCents,
  type DraftItemRow,
  type SimpleMethod,
} from '@/core/casa/casa.form'
import { CATEGORY_LABEL, budgetUsage } from '@/core/casa/casa.report'
import { todayIn } from '@/core/work/work.logic'
import { useConfirmStore } from '@/core/ui/confirm.store'
import { useCreateLink } from '@/core/ui/useRecordLink'
import { useToastStore } from '@/core/ui/toast.store'
import { formatMoney } from '@/shared/lib/format'
import CasaAgreements from './CasaAgreements.vue'
import CasaGroups from './CasaGroups.vue'
import CasaMenu from './CasaMenu.vue'
import CasaReport from './CasaReport.vue'
import CasaShares from './CasaShares.vue'
import CasaSplitFields from './CasaSplitFields.vue'
import CasaStock from './CasaStock.vue'
import CasaStockReview from './CasaStockReview.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import { buttonVariants } from '@/shared/ui/button.variants'
import { fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
  tabListClass,
} from '@/shared/ui/section.variants'

const casa = useCasaStore()
const toast = useToastStore()
const confirm = useConfirmStore()
const spaces = useSpacesStore()
const auth = useAuthStore()
const preferences = usePreferencesStore()

const CURRENCIES = ['EUR', 'BRL', 'USD'] as const
const EXTRA_LABEL = {
  discount: 'Desconto geral',
  delivery: 'Taxa de entrega',
  bags: 'Sacolas',
} as const

const defaultCurrency = computed(() => {
  const { currency } = preferences.prefs
  return (CURRENCIES as readonly string[]).includes(currency) ? currency : 'EUR'
})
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
  { id: 'cardapio', label: 'Cardápio' },
  { id: 'acordos', label: 'Acordos da casa' },
  {
    id: 'acertos',
    label: 'Acertos',
    subs: [
      { id: 'saldos', label: 'Saldos' },
      { id: 'historico', label: 'Histórico' },
    ],
  },
  { id: 'relatorios', label: 'Relatórios' },
]
/** Leitor só vê: as regras e as funções recusam qualquer alteração dele. */
const canEdit = computed(() => spaces.activeSpace?.role !== 'viewer')
const tab = ref('pessoas')
const sub = ref('')
const currentTab = computed(() => TABS.find((t) => t.id === tab.value) ?? TABS[0]!)
const currentSubs = computed(() =>
  (currentTab.value.subs ?? []).filter((item) => canEdit.value || item.id !== 'nova'),
)
// Trocar para um espaço só de leitura com a compra aberta volta para a lista.
watch(canEdit, (can) => {
  if (!can && sub.value === 'nova') sub.value = 'lista'
})

function selectTab(id: string): void {
  stockPurchase.value = null
  tab.value = id
  sub.value = TABS.find((t) => t.id === id)?.subs?.[0]?.id ?? ''
}

// Ligação ao espaço ativo: trocar de espaço reabre as assinaturas; sair encerra tudo.
watch(
  () => spaces.activeSpace?.id ?? null,
  (id) => {
    if (id) casa.start(id, uid.value)
    else casa.stop()
  },
  { immediate: true },
)
onUnmounted(() => casa.stop())

function money(cents: number, currency: string): string {
  return formatMoney(cents, currency, preferences.prefs.locale)
}

/** O aviso de orçamento aparece em qualquer aba: ninguém precisa abrir o relatório para saber. */
const thisMonth = computed(() => todayIn(timeZone.value).slice(0, 7))
const budgetAlerts = computed(() =>
  budgetUsage(casa.purchases, casa.budgets ?? [], thisMonth.value).filter(
    ({ state }) => state !== 'ok',
  ),
)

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
    !(await confirm.ask({
      title: `Desfazer o vínculo de ${person.name} com a conta?`,
      text: 'A pessoa deixa de estar ligada à conta. Compras, saldos e acertos não mudam.',
      action: 'Desfazer vínculo',
      destructive: true,
    }))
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

async function removeFromList(item: CasaShoppingItem): Promise<void> {
  message.value = ''
  const failure = { actionError: null as string | null }
  const save = async (record: CasaShoppingItem, state: CasaShoppingItem['state']) => {
    try {
      await casa.setShoppingState(record, state, uid.value)
      return true
    } catch {
      failure.actionError = 'Não foi possível atualizar o item. Tente de novo.'
      return false
    }
  }
  await toast.removeWithUndo(item, {
    store: failure,
    list: () => casa.shopping ?? [],
    remove: () => save(item, 'removed'),
    restore: (latest) => save(latest, item.state),
    removed: `${item.name} saiu da lista.`,
    restored: `${item.name} voltou à lista.`,
  })
}

// ---------- Nova compra ----------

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

function resetPurchase(): void {
  editing.value = null
  purchaseId = crypto.randomUUID()
  purchase.description = ''
  purchase.category = ''
  purchase.date = todayIn(timeZone.value, new Date())
  purchase.currency = defaultCurrency.value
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

useCreateLink(
  () => ready.value && !casa.loading,
  async () => {
    if (!canEdit.value) return null
    if (editing.value) {
      const discard = await confirm.ask({
        title: 'Descartar a edição da compra?',
        text: `O que você mudou em "${editing.value.description}" não foi salvo e será perdido.`,
        action: 'Descartar edição',
        destructive: true,
      })
      if (!discard) return null
      resetPurchase()
    }
    if (!formPeople.value.length) {
      selectTab('pessoas')
      message.value = 'Cadastre pelo menos uma pessoa para registrar compras.'
      return 'casa-nova-pessoa'
    }
    selectTab('compras')
    sub.value = 'nova'
    return 'casa-compra-descricao'
  },
)

async function startEdit(entry: CasaPurchase): Promise<void> {
  const started = purchase.description || purchase.items.some((row) => row.name || row.price)
  if (
    started &&
    !(await confirm.ask({
      title: 'Descartar a compra que está no formulário?',
      text: `Ela não foi salva e será perdida para você editar "${entry.description}".`,
      action: 'Descartar e editar',
      destructive: true,
    }))
  ) {
    return
  }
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
  message.value = ''
  formError.value = ''
  receiptWarnings.value = []
  tab.value = 'compras'
  sub.value = 'nova'
}

function openHistory(): void {
  resetPurchase()
  formError.value = ''
  tab.value = 'acertos'
  sub.value = 'historico'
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
const groupNames = computed(() => new Map(casa.groups?.map((group) => [group.id, group.name])))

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
const splitPeople = computed(() => purchase.participantIds.map((id) => ({ id, name: nameOf(id) })))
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
        nameOf,
      )
    : readSplit(purchase.split, participantIds, nameOf)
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
    return new Map(
      read.map(({ row }, index) => [row, money(totals[index]!.totalCents, purchase.currency)]),
    )
  } catch {
    return new Map<DraftItemRow, string>()
  }
})

/** Quem pagou, ou o problema a mostrar. O total que não fecha fica para o servidor explicar. */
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
  return readPayers(purchase.paid, participantsOrder.value, total, nameOf, (cents) =>
    money(cents, purchase.currency),
  )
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
    if (editing.value) {
      openHistory()
      message.value = 'Compra atualizada.'
      return
    }
    message.value = 'Compra registrada.'
    resetPurchase()
    if (canStock(saved)) stockPurchase.value = saved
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
function canStock({ id, items }: CasaPurchase): boolean {
  return (
    casa.products !== null &&
    casa.stockEntries !== null &&
    !stockedIds.value.has(id) &&
    items.some((item) => item.unitCents >= 0)
  )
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
    purchase.items = rows.length ? rows : [emptyRow()]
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

/** Valor digitado por acerto sugerido; vazio registra o valor todo. */
const settleTexts = reactive<Record<string, string>>({})
function settleKey(currency: string, fromId: string, toId: string): string {
  return `${currency}-${fromId}-${toId}`
}

async function settle(
  currency: string,
  fromId: string,
  toId: string,
  owedCents: number,
): Promise<void> {
  if (settleBusy.value) return
  const key = settleKey(currency, fromId, toId)
  const cents = settlementCents(settleTexts[key] ?? '', owedCents)
  if (cents === null) {
    message.value = `Informe um valor de até ${money(owedCents, currency)} para o acerto.`
    return
  }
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
    settleTexts[key] = ''
    message.value = `Acerto de ${money(cents, currency)} registrado.`
  } catch (error) {
    message.value =
      error instanceof CasaApiError ? error.message : 'Não foi possível registrar o acerto.'
  } finally {
    settleBusy.value = false
  }
}

/** A conta de cada compra só é montada quando a pessoa abre. */
const openShares = reactive(new Set<string>())
function toggleShares(id: string, open: boolean): void {
  if (open) openShares.add(id)
  else openShares.delete(id)
}

const deletingId = ref<string | null>(null)
async function removePurchase(entry: CasaPurchase): Promise<void> {
  const inStock = stockedIds.value.has(entry.id) ? ' O que entrou no estoque continua lá.' : ''
  if (
    !(await confirm.ask({
      title: 'Excluir esta compra?',
      text: `"${entry.description}", de ${money(entry.totalCents, entry.currency)}, será excluída. Os saldos são refeitos sem ela, e os acertos já registrados continuam valendo.${inStock}`,
      action: 'Excluir compra',
      destructive: true,
    }))
  ) {
    return
  }
  deletingId.value = entry.id
  message.value = ''
  try {
    await casa.deletePurchase(entry)
    if (editing.value?.id === entry.id) resetPurchase()
    if (stockPurchase.value?.id === entry.id) stockPurchase.value = null
    message.value = `Compra "${entry.description}" excluída.`
  } catch (error) {
    message.value =
      error instanceof CasaApiError ? error.message : 'Não foi possível excluir agora.'
  } finally {
    deletingId.value = null
  }
}

function payersText({ payerId, payers, currency }: CasaPurchase): string {
  if (!payers) return nameOf(payerId)
  return payers.map((p) => `${nameOf(p.personId)} (${money(p.cents, currency)})`).join(' e ')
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
  <div class="space-y-6">
    <PageHeader
      title="Casa"
      description="Pessoas, lista de compras, divisão de despesas e acertos do espaço."
    />

    <p v-if="casa.error" role="alert" class="text-sm text-destructive">{{ casa.error }}</p>
    <p v-if="!ready || casa.loading" role="status" class="text-sm text-muted-foreground">
      Carregando a Casa…
    </p>
    <p v-if="!canEdit" class="text-sm text-muted-foreground">
      Você tem acesso de leitura neste espaço.
    </p>
    <p v-if="message" role="status" class="text-sm text-muted-foreground">{{ message }}</p>
    <ul v-if="budgetAlerts.length" aria-label="Avisos de orçamento" class="space-y-1 text-sm">
      <li
        v-for="{ budget, spentCents, percent, state } in budgetAlerts"
        :key="budget.id"
        :class="state === 'over' ? 'text-destructive' : ''"
      >
        {{ CATEGORY_LABEL[budget.category] }}:
        {{
          state === 'over'
            ? `passou ${money(spentCents - budget.cents, budget.currency)} do orçamento do mês`
            : `${percent}% do orçamento do mês já usado`
        }}
        ({{ money(spentCents, budget.currency) }} de {{ money(budget.cents, budget.currency) }}).
      </li>
    </ul>

    <nav aria-label="Seções da Casa" class="space-y-2">
      <div role="tablist" aria-label="Seções" :class="tabListClass">
        <Button
          v-for="item in TABS"
          :key="item.id"
          role="tab"
          :aria-selected="tab === item.id"
          variant="tab"
          size="sm"
          @click="selectTab(item.id)"
        >
          {{ item.label }}
        </Button>
      </div>
      <div
        v-if="currentSubs.length > 1"
        role="tablist"
        aria-label="Subseções"
        class="flex flex-wrap gap-1 pl-1"
      >
        <Button
          v-for="item in currentSubs"
          :key="item.id"
          role="tab"
          :aria-selected="sub === item.id"
          variant="ghost"
          size="sm"
          class="text-muted-foreground aria-selected:bg-muted aria-selected:text-foreground"
          @click="sub = item.id"
        >
          {{ item.label }}
        </Button>
      </div>
    </nav>

    <section
      v-if="tab === 'pessoas'"
      aria-labelledby="casa-pessoas"
      :class="sectionClass"
      class="space-y-3"
    >
      <h2 id="casa-pessoas" :class="sectionTitleClass">Pessoas</h2>
      <form v-if="canEdit" class="flex flex-wrap items-end gap-3" @submit.prevent="addPerson">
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
      <ul v-if="casa.people.length" :class="ruledListClass" class="text-sm">
        <li
          v-for="person in casa.people"
          :key="person.id"
          class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2"
        >
          <span class="flex min-w-0 flex-wrap items-center gap-2">
            <span :class="person.active ? '' : 'text-muted-foreground line-through'">{{
              person.name
            }}</span>
            <span v-if="!canEdit && !person.active" class="text-muted-foreground">(inativa)</span>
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
            <Button v-if="canEdit" variant="ghost" size="sm" @click="togglePerson(person)">
              {{ person.active ? 'Desativar' : 'Reativar' }} {{ person.name }}
            </Button>
          </span>
        </li>
      </ul>
      <p v-else :class="emptyClass">Nenhuma pessoa cadastrada ainda.</p>
    </section>

    <CasaStockReview
      v-if="stockPurchase && canEdit"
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
      :can-edit="canEdit"
      :locale="preferences.prefs.locale"
    />

    <CasaAgreements
      v-if="tab === 'acordos' && ready && !casa.loading"
      :uid="uid"
      :time-zone="timeZone"
      :can-edit="canEdit"
    />

    <CasaMenu
      v-if="tab === 'cardapio' && ready && !casa.loading"
      :uid="uid"
      :can-edit="canEdit"
      :time-zone="timeZone"
    />

    <CasaReport
      v-if="tab === 'relatorios' && ready && !casa.loading"
      :key="casa.workspaceId ?? ''"
      :uid="uid"
      :this-month="thisMonth"
      :currencies="CURRENCIES"
      :default-currency="defaultCurrency"
      :locale="preferences.prefs.locale"
      :can-edit="canEdit"
    />

    <CasaGroups v-if="tab === 'pessoas' && ready && !casa.loading" :uid="uid" :can-edit="canEdit" />

    <section
      v-if="tab === 'compras' && sub === 'lista'"
      aria-labelledby="casa-lista"
      :class="sectionClass"
      class="space-y-3"
    >
      <h2 id="casa-lista" :class="sectionTitleClass">Lista de compras</h2>
      <form v-if="canEdit" class="flex flex-wrap items-end gap-3" @submit.prevent="addItem">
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
      <ul v-if="casa.openShopping.length" :class="ruledListClass" class="text-sm">
        <li
          v-for="item in casa.openShopping"
          :key="item.id"
          class="flex flex-wrap items-center justify-between gap-3 py-2"
        >
          <span :class="item.state === 'bought' ? 'text-muted-foreground line-through' : ''">
            {{ item.name
            }}<span v-if="item.qty" class="text-muted-foreground"> — {{ item.qty }}</span>
          </span>
          <span v-if="!canEdit && item.state === 'bought'" class="text-muted-foreground">
            Comprado
          </span>
          <span v-if="canEdit" class="flex flex-wrap gap-1">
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
              @click="removeFromList(item)"
            >
              Remover
            </Button>
          </span>
        </li>
      </ul>
      <p v-else class="text-sm text-muted-foreground">A lista está vazia.</p>
    </section>

    <section
      v-if="tab === 'compras' && sub === 'nova' && canEdit"
      aria-labelledby="casa-compra"
      :class="sectionClass"
      class="space-y-4"
    >
      <h2 id="casa-compra" :class="sectionTitleClass">
        {{ editing ? `Editar compra: ${editing.description}` : 'Nova compra' }}
      </h2>
      <p v-if="editing && stockedIds.has(editing.id)" class="text-sm text-muted-foreground">
        Esta compra já entrou no estoque. As quantidades de lá não mudam com a edição.
      </p>
      <p v-if="formPeople.length < 1" class="text-sm text-muted-foreground">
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
              <option v-for="code in CURRENCIES" :key="code" :value="code">{{ code }}</option>
            </select>
          </div>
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

        <fieldset v-if="!editing" class="space-y-2">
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

        <fieldset class="space-y-2">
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
              <option value="items">Item por item</option>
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

        <section v-if="preview" aria-labelledby="casa-previa" class="max-w-md space-y-2">
          <h3 id="casa-previa" class="text-sm font-medium">Quanto fica para cada um</h3>
          <CasaShares :purchase="preview" :name-of="nameOf" :locale="preferences.prefs.locale" />
        </section>

        <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
        <div class="flex flex-wrap gap-2">
          <Button type="submit" :busy="purchaseBusy" :disabled="!ready">
            <template v-if="editing">{{ purchaseBusy ? 'Salvando…' : 'Salvar mudanças' }}</template>
            <template v-else>{{ purchaseBusy ? 'Registrando…' : 'Registrar compra' }}</template>
          </Button>
          <Button v-if="editing" variant="outline" :disabled="purchaseBusy" @click="openHistory">
            Cancelar edição
          </Button>
        </div>
      </form>
    </section>

    <section
      v-if="tab === 'acertos' && sub === 'saldos'"
      aria-labelledby="casa-saldos"
      :class="sectionClass"
      class="space-y-4"
    >
      <h2 id="casa-saldos" :class="sectionTitleClass">Saldos e acertos</h2>
      <p v-if="balanceCurrencies.length === 0" :class="emptyClass">
        Nenhuma compra registrada ainda.
      </p>
      <div v-for="currency in balanceCurrencies" :key="currency" class="space-y-2">
        <h3 class="text-sm font-medium">{{ currency }}</h3>
        <ul :class="ruledListClass" class="text-sm">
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
              <template v-if="canEdit">
                <label
                  class="ml-auto text-xs text-muted-foreground"
                  :for="`casa-acerto-${settleKey(currency, transfer.fromId, transfer.toId)}`"
                  >Pagar só uma parte</label
                >
                <input
                  :id="`casa-acerto-${settleKey(currency, transfer.fromId, transfer.toId)}`"
                  v-model="settleTexts[settleKey(currency, transfer.fromId, transfer.toId)]"
                  inputmode="decimal"
                  :aria-label="`Pagar só uma parte: valor de ${nameOf(transfer.fromId)} a ${nameOf(transfer.toId)}`"
                  :placeholder="money(transfer.cents, currency)"
                  :class="fieldClass"
                  class="w-28"
                />
                <Button
                  variant="outline"
                  size="sm"
                  :busy="settleBusy"
                  :aria-label="`Registrar acerto: ${nameOf(transfer.fromId)} paga ${money(transfer.cents, currency)} a ${nameOf(transfer.toId)}`"
                  @click="settle(currency, transfer.fromId, transfer.toId, transfer.cents)"
                >
                  Registrar acerto
                </Button>
              </template>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section
      v-if="tab === 'acertos' && sub === 'historico'"
      aria-labelledby="casa-historico"
      :class="sectionClass"
      class="space-y-3"
    >
      <h2 id="casa-historico" :class="sectionTitleClass">Histórico</h2>
      <ul v-if="historyPurchases.length" :class="ruledListClass" class="text-sm">
        <li
          v-for="entry in historyPurchases"
          :key="entry.id"
          class="flex flex-wrap justify-between gap-2 py-2"
        >
          <span
            >{{ entry.date }} · {{ entry.description
            }}{{ entry.category ? ` · ${CATEGORY_LABEL[entry.category]}` : '' }} · pago por
            {{ payersText(entry)
            }}{{
              entry.groupId ? ` · dividido por ${groupNames.get(entry.groupId) ?? 'um grupo'}` : ''
            }}</span
          >
          <span class="flex flex-wrap items-center gap-2">
            <Button
              v-if="canEdit && canStock(entry)"
              variant="ghost"
              size="sm"
              :aria-label="`Pôr ${entry.description} no estoque`"
              @click="stockPurchase = entry"
            >
              Pôr no estoque
            </Button>
            <template v-if="canEdit">
              <Button
                variant="ghost"
                size="sm"
                :aria-label="`Editar ${entry.description}`"
                :disabled="purchaseBusy"
                @click="startEdit(entry)"
              >
                Editar
              </Button>
              <Button
                variant="ghost"
                size="sm"
                :aria-label="`Excluir ${entry.description}`"
                :busy="deletingId === entry.id"
                @click="removePurchase(entry)"
              >
                Excluir
              </Button>
            </template>
            <span class="font-medium">{{ money(entry.totalCents, entry.currency) }}</span>
          </span>
          <details
            class="w-full max-w-md"
            @toggle="toggleShares(entry.id, ($event.target as HTMLDetailsElement).open)"
          >
            <summary
              class="cursor-pointer py-1 text-muted-foreground"
              :aria-label="`Como foi dividida: ${entry.description}`"
            >
              Como foi dividida
            </summary>
            <CasaShares
              v-if="openShares.has(entry.id)"
              class="py-2"
              :purchase="entry"
              :name-of="nameOf"
              :locale="preferences.prefs.locale"
            />
          </details>
        </li>
      </ul>
      <ul v-if="historySettlements.length" :class="ruledListClass" class="text-sm">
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
