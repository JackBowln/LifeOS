<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Link2, MessageCircle, Pencil, Plus, Share2, Trash2 } from 'lucide-vue-next'
import {
  CASA_DEFAULT_LIST_ID,
  CASA_MAX_LISTS,
  CASA_MAX_LIST_PURCHASE,
  type CasaShoppingItem,
  type CasaShoppingList,
} from '@lifeos/contracts'
import { useCasaStore } from '@/core/casa/casa.store'
import {
  boughtText,
  itemsOfList,
  listIdOf,
  shareText,
  whatsappUrl,
  type ShoppingListView,
} from '@/core/casa/casa.shopping'
import { ExpectedError } from '@/core/offline/errors'
import { isOnline } from '@/core/offline/network'
import TrashList from '@/core/ui/TrashList.vue'
import { useToastStore } from '@/core/ui/toast.store'
import { sendText } from '@/core/ui/sendText'
import { useDraftSheet, useSheet } from '@/core/ui/useSheet'
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { ruledListClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import ListLinkSheet from './ListLinkSheet.vue'

/** Listas de compras da Casa (LIFE-120): tudo aparece na hora e vai para a conta pela fila. */
const props = defineProps<{ uid: string; canEdit: boolean }>()
const emit = defineEmits<{ conclude: [list: ShoppingListView] }>()

const casa = useCasaStore()
const toast = useToastStore()
const route = useRoute()
const router = useRouter()

// ---------- Lista aberta, guardada no endereço ----------

const listId = ref(CASA_DEFAULT_LIST_ID)
watch(
  () => route.query.lista,
  (id) => {
    if (route.path === '/casa') listId.value = typeof id === 'string' ? id : CASA_DEFAULT_LIST_ID
  },
  { immediate: true },
)
const list = computed(() => casa.lists.find(({ id }) => id === listId.value) ?? casa.lists[0]!)
const items = computed(() => itemsOfList(casa.shopping, list.value.id))
const boughtCount = computed(() => items.value.filter(({ state }) => state === 'bought').length)

async function openList(id: string): Promise<void> {
  listId.value = id
  const query = { ...route.query, lista: id }
  if (id === CASA_DEFAULT_LIST_ID) delete (query as { lista?: string }).lista
  await router.replace({ query })
}

/** Só falha se o navegador não deixar guardar, ou com uma decisão pendente sobre o mesmo registro. */
function attempt(action: () => void): string | null {
  try {
    action()
    return null
  } catch (cause) {
    return cause instanceof ExpectedError
      ? cause.message
      : 'Não foi possível guardar neste aparelho. Tente de novo.'
  }
}
function run(action: () => void): boolean {
  const text = attempt(action)
  if (text) toast.show({ text, failed: true })
  return text === null
}

// ---------- Itens ----------

const itemName = ref('')
const itemQty = ref('')
const nameField = ref<HTMLInputElement | null>(null)

function addItem(): void {
  const name = itemName.value.trim()
  if (name && run(() => casa.addShoppingItem(list.value.id, name, itemQty.value, props.uid))) {
    itemName.value = ''
    itemQty.value = ''
  }
  // No mesmo toque: depois de esperar, o celular não abriria o teclado.
  nameField.value?.focus()
}

function toggle(item: CasaShoppingItem, event: Event): void {
  const box = event.target as HTMLInputElement
  const state = box.checked ? 'bought' : 'to_buy'
  if (!run(() => casa.setShoppingState(item, state, props.uid))) box.checked = !box.checked
}

async function removeWithUndo<T extends { id: string; version: number }>(
  record: T,
  current: () => readonly T[],
  save: (target: T, removed: boolean) => void,
  texts: { removed: string; restored: string },
): Promise<boolean> {
  const store = { actionError: null as string | null }
  const write = async (target: T, removed: boolean) => {
    store.actionError = attempt(() => save(target, removed))
    return store.actionError === null
  }
  return toast.removeWithUndo(record, {
    store,
    list: current,
    remove: () => write(record, true),
    restore: (latest) => write(latest, false),
    ...texts,
  })
}

const removeItem = (item: CasaShoppingItem) =>
  removeWithUndo(
    item,
    () => casa.shopping,
    (target, removed) => casa.setShoppingState(target, removed ? 'removed' : item.state, props.uid),
    { removed: `${item.name} saiu da lista.`, restored: `${item.name} voltou à lista.` },
  )

/** Concluir a compra também tira o item da lista, e o registro não diz qual dos dois foi. */
const gone = computed(() =>
  casa.shopping.filter((item) => item.state === 'removed' && listIdOf(item) === list.value.id),
)
const goneStore = { actionError: null as string | null }
async function bringBack(item: CasaShoppingItem): Promise<boolean> {
  goneStore.actionError = attempt(() => casa.setShoppingState(item, 'to_buy', props.uid))
  return goneStore.actionError === null
}

// ---------- Listas ----------

const listName = ref('')
/** Nulo: lista nova. */
const renaming = ref<string | null>(null)
const problem = ref<string | null>(null)
const { open, dirty, dismiss, show } = useDraftSheet(() => listName.value)

function editList(id: string | null): void {
  renaming.value = id
  listName.value = id ? list.value.name : ''
  problem.value = null
  show()
}

async function saveList(): Promise<void> {
  const name = listName.value.trim()
  if (!name) {
    problem.value = 'Informe um nome.'
    return
  }
  let id = ''
  problem.value = attempt(() => {
    id = casa.saveShoppingList(renaming.value, name, props.uid)
  })
  if (problem.value) return
  open.value = false
  // A folha segura a troca de endereço enquanto está aberta.
  await nextTick()
  await openList(id)
}

async function removeList(record: CasaShoppingList): Promise<void> {
  const done = await removeWithUndo(
    record,
    () => casa.shoppingLists ?? [],
    (target, removed) =>
      casa.setShoppingListState(target, removed ? 'removed' : 'active', props.uid),
    {
      removed: `A lista ${record.name} foi removida.`,
      restored: `A lista ${record.name} voltou.`,
    },
  )
  if (done) await openList(CASA_DEFAULT_LIST_ID)
}

const removedLists = computed(() =>
  (casa.shoppingLists ?? []).filter(
    ({ id, state }) => id !== CASA_DEFAULT_LIST_ID && state === 'removed',
  ),
)
function removedLabel(record: CasaShoppingList): string {
  const count = itemsOfList(casa.shopping, record.id).length
  return `${record.name} (${count} ${count === 1 ? 'item' : 'itens'})`
}
async function bringListBack(record: CasaShoppingList): Promise<boolean> {
  goneStore.actionError =
    casa.lists.length >= CASA_MAX_LISTS
      ? `Use até ${CASA_MAX_LISTS} listas. Remova uma para restaurar esta.`
      : attempt(() => casa.setShoppingListState(record, 'active', props.uid))
  return goneStore.actionError === null
}

const listActions = computed(() => {
  const record = casa.shoppingLists?.find(({ id }) => id === list.value.id)
  return [
    { label: 'Renomear lista', icon: Pencil, run: () => editList(list.value.id) },
    ...(record && record.id !== CASA_DEFAULT_LIST_ID
      ? [
          {
            label: 'Remover lista',
            icon: Trash2,
            destructive: true,
            run: () => removeList(record),
          },
        ]
      : []),
  ]
})

// ---------- Compartilhar ----------

const share = () =>
  sendText(shareText(list.value.name, items.value), {
    copied: 'Lista copiada. Cole onde quiser enviar.',
    failed: 'Não foi possível copiar a lista.',
  })

const { open: linkOpen, dismiss: dismissLink } = useSheet(() => false)
const whatsapp = () =>
  window.open(whatsappUrl(list.value.name, items.value), '_blank', 'noopener,noreferrer')
/** Lista vazia ainda abre o menu para quem edita: pode haver um link a desligar. */
const shareActions = computed(() => [
  ...(items.value.length
    ? [
        { label: 'WhatsApp', icon: MessageCircle, run: whatsapp },
        { label: 'Enviar texto', icon: Share2, run: share },
      ]
    : []),
  ...(props.canEdit && casa.shoppingLists
    ? [{ label: 'Enviar link', icon: Link2, run: () => (linkOpen.value = true) }]
    : []),
])
</script>

<template>
  <section aria-labelledby="casa-lista" :class="sectionClass" class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="casa-lista" :class="sectionTitleClass">Lista de compras</h2>
      <div class="flex items-center gap-1">
        <ActionMenu
          :label="`Compartilhar ${list.name}`"
          :items="shareActions"
          :disabled="!shareActions.length"
        >
          <Button variant="ghost" size="sm" :disabled="!shareActions.length">
            <Share2 class="size-4" aria-hidden="true" />Compartilhar
          </Button>
        </ActionMenu>
        <ActionMenu
          v-if="canEdit && casa.shoppingLists"
          :label="`Mais ações de ${list.name}`"
          :items="listActions"
        />
      </div>
    </div>

    <div
      v-if="casa.lists.length > 1 || (canEdit && casa.shoppingLists)"
      role="group"
      aria-label="Listas"
      class="flex flex-wrap gap-1"
    >
      <Button
        v-for="entry in casa.lists"
        :key="entry.id"
        variant="ghost"
        size="sm"
        class="max-w-full text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
        :aria-pressed="entry.id === list.id"
        @click="openList(entry.id)"
      >
        <span class="truncate">{{ entry.name }}</span>
      </Button>
      <Button
        v-if="canEdit && casa.shoppingLists && casa.lists.length < CASA_MAX_LISTS"
        variant="ghost"
        size="sm"
        @click="editList(null)"
      >
        <Plus class="size-4" aria-hidden="true" />Nova lista
      </Button>
    </div>

    <form v-if="canEdit" class="flex flex-wrap items-end gap-3" @submit.prevent="addItem">
      <div class="min-w-40 flex-1 space-y-1 sm:max-w-64">
        <label for="casa-item-nome" class="text-sm font-medium">Item</label>
        <input
          id="casa-item-nome"
          ref="nameField"
          v-model="itemName"
          autocomplete="off"
          enterkeyhint="done"
          :class="fieldClass"
          maxlength="120"
        />
      </div>
      <div class="w-28 space-y-1">
        <label for="casa-item-qtd" class="text-sm font-medium">Quantidade</label>
        <input
          id="casa-item-qtd"
          v-model="itemQty"
          autocomplete="off"
          enterkeyhint="done"
          :class="fieldClass"
          maxlength="40"
        />
      </div>
      <Button type="submit" :disabled="!itemName.trim()">Adicionar à lista</Button>
    </form>

    <template v-if="items.length">
      <p role="status" class="text-sm text-muted-foreground">{{ boughtText(items) }}</p>
      <ul :aria-label="list.name" :class="ruledListClass" class="text-sm">
        <li v-for="item in items" :key="item.id" class="flex items-center gap-2">
          <component
            :is="canEdit ? 'label' : 'span'"
            class="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-2"
            :class="canEdit ? 'cursor-pointer' : ''"
          >
            <input
              v-if="canEdit"
              type="checkbox"
              class="size-5 shrink-0"
              :checked="item.state === 'bought'"
              @change="toggle(item, $event)"
            />
            <span
              class="min-w-0 wrap-anywhere"
              :class="item.state === 'bought' ? 'text-muted-foreground line-through' : ''"
            >
              {{ item.name }}
              <span v-if="item.qty" class="text-muted-foreground">({{ item.qty }})</span>
            </span>
          </component>
          <span v-if="!canEdit && item.state === 'bought'" class="text-muted-foreground">
            Comprado
          </span>
          <Button
            v-if="canEdit"
            variant="ghost"
            size="sm"
            :aria-label="`Remover ${item.name} da lista`"
            @click="removeItem(item)"
          >
            Remover
          </Button>
        </li>
      </ul>
      <div v-if="canEdit" class="space-y-2">
        <Button
          size="sm"
          :disabled="!boughtCount || boughtCount > CASA_MAX_LIST_PURCHASE || !isOnline"
          @click="emit('conclude', list)"
        >
          Concluir compra
        </Button>
        <p v-if="!isOnline" class="text-sm text-muted-foreground">
          Sem internet: não dá para concluir a compra agora. O que você marcou continua guardado.
        </p>
        <p v-else-if="!boughtCount" class="text-sm text-muted-foreground">
          Marque o que foi comprado para concluir e dividir o valor.
        </p>
        <p v-else-if="boughtCount > CASA_MAX_LIST_PURCHASE" class="text-sm text-muted-foreground">
          Dá para concluir até {{ CASA_MAX_LIST_PURCHASE }} itens por vez. Desmarque alguns e
          conclua em partes.
        </p>
      </div>
    </template>
    <p v-else class="text-sm text-muted-foreground">A lista está vazia.</p>
    <TrashList
      :key="list.id"
      title="Retirados e comprados"
      :items="gone"
      :label="(item) => (item.qty ? `${item.name} (${item.qty})` : item.name)"
      :store="goneStore"
      :restore="bringBack"
      :can-restore="canEdit"
    />
    <TrashList
      title="Listas removidas"
      :items="removedLists"
      :label="removedLabel"
      :store="goneStore"
      :restore="bringListBack"
      :can-restore="canEdit"
    />

    <ListLinkSheet
      :open="linkOpen"
      :list="{ workspaceId: casa.workspaceId ?? '', listId: list.id, name: list.name }"
      @dismiss="dismissLink"
    />
    <FormSheet
      :open="open"
      :title="renaming ? 'Renomear lista' : 'Nova lista'"
      :submit-label="renaming ? 'Salvar nome' : 'Criar lista'"
      :dirty="dirty"
      :error="problem"
      @dismiss="dismiss"
      @submit="saveList"
    >
      <div class="space-y-1">
        <label for="casa-lista-nome" class="text-sm font-medium">Nome da lista</label>
        <input
          id="casa-lista-nome"
          v-model="listName"
          autocomplete="off"
          :class="fieldClass"
          maxlength="60"
        />
      </div>
    </FormSheet>
  </section>
</template>
