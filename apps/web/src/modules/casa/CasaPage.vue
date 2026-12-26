<script setup lang="ts">
import { computed, nextTick, onUnmounted, reactive, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import type { CasaPerson, CasaPurchase, CasaShoppingItem } from '@lifeos/contracts'
import { useCasaStore } from '@/core/casa/casa.store'
import { CasaApiError } from '@/core/casa/casa.repo'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useAuthStore } from '@/core/auth/auth.store'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { env } from '@/core/config/env'
import { purchaseToItems } from '@/core/casa/casa.stock'
import { settlementCents } from '@/core/casa/casa.form'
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
import CasaStock from './CasaStock.vue'
import CasaStockReview from './CasaStockReview.vue'
import PurchaseFlow from './PurchaseFlow.vue'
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

const defaultCurrency = computed(() => {
  const { currency } = preferences.prefs
  return (CURRENCIES as readonly string[]).includes(currency) ? currency : 'EUR'
})
const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)
const uid = computed(() => auth.user?.uid ?? '')
// Sem espaço carregado, escrever falharia: as ações ficam desligadas até o espaço chegar.
const ready = computed(() => casa.workspaceId !== null)
const loaded = computed(() => ready.value && !casa.loading)
const message = ref('')

const TABS = [
  { id: 'resumo', label: 'Resumo' },
  { id: 'compras', label: 'Compras' },
  { id: 'estoque', label: 'Estoque' },
  { id: 'cardapio', label: 'Cardápio' },
  { id: 'mais', label: 'Mais' },
] as const
const MORE_TABS = [
  { id: 'pessoas', label: 'Pessoas' },
  { id: 'acordos', label: 'Acordos da casa' },
  { id: 'acertos', label: 'Acertos' },
  { id: 'relatorios', label: 'Relatórios' },
] as const
/** Leitor só vê: as regras e as funções recusam qualquer alteração dele. */
const canEdit = computed(() => spaces.activeSpace?.role !== 'viewer')
// A aba vive no endereço (ADR-138): recarregar ou guardar o link volta para ela.
const route = useRoute()
const router = useRouter()
const tab = ref('resumo')
const inMore = computed(() => MORE_TABS.some(({ id }) => id === tab.value))
watch(
  () => route.query.aba,
  (id) => {
    if (route.path !== '/casa') return
    const known = [...TABS, ...MORE_TABS].some((item) => item.id === id && id !== 'mais')
    tab.value = known ? String(id) : 'resumo'
  },
  { immediate: true },
)

async function selectTab(id: string): Promise<void> {
  stockPurchase.value = null
  const aba = id === 'mais' ? MORE_TABS[0].id : id
  tab.value = aba
  await router.replace({ query: aba === 'resumo' ? {} : { aba } })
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

const flow = useTemplateRef<InstanceType<typeof PurchaseFlow>>('flow')
const flowOpen = computed(() => flow.value?.open ?? false)

async function newPurchase(): Promise<void> {
  if (casa.activePeople.length) {
    await flow.value?.start()
    return
  }
  await selectTab('pessoas')
  message.value = 'Cadastre pelo menos uma pessoa para registrar compras.'
  await nextTick()
  document.getElementById('casa-nova-pessoa')?.focus()
}

useCreateLink(
  () => loaded.value && flow.value !== null,
  async () => {
    if (!canEdit.value) return null
    if (!casa.activePeople.length) {
      // Depois de o próprio link sair do endereço: as duas trocas juntas se anulariam.
      await nextTick()
      await newPurchase()
      return 'casa-nova-pessoa'
    }
    // Uma compra nova já em andamento continua como está.
    const drafting = flowOpen.value && !flow.value?.editing
    if (!drafting && !(await flow.value?.start())) return null
    return 'casa-compra-descricao'
  },
)

async function purchaseSaved(saved: CasaPurchase, edited: boolean): Promise<void> {
  await selectTab('compras')
  message.value = edited ? 'Compra atualizada.' : 'Compra registrada.'
  if (!edited && canStock(saved)) stockPurchase.value = saved
}

const groupNames = computed(() => new Map(casa.groups?.map((group) => [group.id, group.name])))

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
    if (stockPurchase.value?.id === entry.id) stockPurchase.value = null
    message.value = `Compra "${entry.description}" excluída.`
  } catch (error) {
    message.value =
      error instanceof CasaApiError ? error.message : 'Não foi possível excluir agora.'
  } finally {
    deletingId.value = null
  }
}

function payersText({
  payerId,
  payers,
  currency,
}: Pick<CasaPurchase, 'payerId' | 'payers' | 'currency'>): string {
  if (!payers) return nameOf(payerId)
  return payers.map((p) => `${nameOf(p.personId)} (${money(p.cents, currency)})`).join(' e ')
}

const hasSuggestions = computed(() =>
  Object.values(casa.suggested).some((transfers) => transfers.length > 0),
)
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
      :description="
        flowOpen ? undefined : 'Lista de compras, despesas divididas e o dia a dia da casa.'
      "
    >
      <template v-if="canEdit && !flowOpen" #actions>
        <Button id="casa-nova-compra" size="sm" :disabled="!loaded" @click="newPurchase">
          <Plus class="size-4" aria-hidden="true" />Nova compra
        </Button>
      </template>
    </PageHeader>

    <PurchaseFlow
      v-if="canEdit"
      :key="casa.workspaceId ?? ''"
      ref="flow"
      :currencies="CURRENCIES"
      :default-currency="defaultCurrency"
      :time-zone="timeZone"
      :locale="preferences.prefs.locale"
      :name-of="nameOf"
      :payers-text="payersText"
      :stocked-ids="stockedIds"
      @saved="purchaseSaved"
    />

    <!-- Escondido, e não retirado: o que estava sendo digitado nas abas continua lá. -->
    <div v-show="!flowOpen" class="space-y-6">
      <p v-if="casa.error" role="alert" class="text-sm text-destructive">{{ casa.error }}</p>
      <p v-if="!loaded" role="status" class="text-sm text-muted-foreground">Carregando a Casa…</p>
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
            :aria-selected="item.id === 'mais' ? inMore : tab === item.id"
            variant="tab"
            size="sm"
            class="max-sm:flex-1 max-sm:px-1.5 max-[24rem]:text-[0.8125rem]"
            @click="selectTab(item.id)"
          >
            {{ item.label }}
          </Button>
        </div>
        <div
          v-if="inMore"
          role="tablist"
          aria-label="Mais seções"
          class="flex flex-wrap gap-1 pl-1"
        >
          <Button
            v-for="item in MORE_TABS"
            :key="item.id"
            role="tab"
            :aria-selected="tab === item.id"
            variant="ghost"
            size="sm"
            class="shrink-0 text-muted-foreground aria-selected:bg-muted aria-selected:text-foreground"
            @click="selectTab(item.id)"
          >
            {{ item.label }}
          </Button>
        </div>
      </nav>

      <section
        v-if="tab === 'pessoas' && loaded"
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
                  linkByPerson.has(person.id) &&
                  (isOwner || linkByPerson.get(person.id)?.uid === uid)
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
        v-if="tab === 'estoque' && loaded"
        :uid="uid"
        :can-edit="canEdit"
        :locale="preferences.prefs.locale"
      />

      <CasaAgreements
        v-if="tab === 'acordos' && loaded"
        :uid="uid"
        :time-zone="timeZone"
        :can-edit="canEdit"
      />

      <CasaMenu
        v-if="tab === 'cardapio' && loaded"
        :uid="uid"
        :can-edit="canEdit"
        :time-zone="timeZone"
      />

      <CasaReport
        v-if="tab === 'relatorios' && loaded"
        :key="casa.workspaceId ?? ''"
        :uid="uid"
        :this-month="thisMonth"
        :currencies="CURRENCIES"
        :default-currency="defaultCurrency"
        :locale="preferences.prefs.locale"
        :can-edit="canEdit"
      />

      <CasaGroups v-if="tab === 'pessoas' && loaded" :uid="uid" :can-edit="canEdit" />

      <section
        v-if="tab === 'resumo' && loaded && canEdit && !casa.people.length"
        aria-labelledby="casa-comeco"
        :class="sectionClass"
        class="space-y-3"
      >
        <h2 id="casa-comeco" :class="sectionTitleClass">Comece por quem mora na casa</h2>
        <p class="text-sm text-muted-foreground">
          Com as pessoas cadastradas, cada compra é dividida e os saldos aparecem aqui.
        </p>
        <Button size="sm" @click="newPurchase">Cadastrar pessoas</Button>
      </section>

      <section
        v-if="tab === 'resumo' && loaded"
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
        v-if="(tab === 'resumo' || tab === 'acertos') && loaded"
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
                <template v-if="canEdit && tab === 'acertos'">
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
        <Button
          v-if="canEdit && tab === 'resumo' && hasSuggestions"
          variant="outline"
          size="sm"
          @click="selectTab('acertos')"
        >
          Registrar um acerto
        </Button>
      </section>

      <section
        v-if="tab === 'compras' && loaded"
        aria-labelledby="casa-registradas"
        :class="sectionClass"
        class="space-y-3"
      >
        <h2 id="casa-registradas" :class="sectionTitleClass">Compras registradas</h2>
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
                entry.groupId
                  ? ` · dividido por ${groupNames.get(entry.groupId) ?? 'um grupo'}`
                  : ''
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
                  @click="flow?.start(entry)"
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
        <p v-else :class="emptyClass">Nada registrado ainda.</p>
      </section>

      <section
        v-if="tab === 'acertos' && loaded && historySettlements.length"
        aria-labelledby="casa-acertos-feitos"
        :class="sectionClass"
        class="space-y-3"
      >
        <h2 id="casa-acertos-feitos" :class="sectionTitleClass">Acertos registrados</h2>
        <ul :class="ruledListClass" class="text-sm">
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
      </section>
    </div>
  </div>
</template>
