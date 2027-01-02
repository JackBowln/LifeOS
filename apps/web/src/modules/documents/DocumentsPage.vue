<script setup lang="ts">
import { computed, ref } from 'vue'
import { Trash2 } from 'lucide-vue-next'
import {
  DOCUMENT_CATEGORIES,
  REMINDER_MAX_DAYS,
  type Document,
  type DocumentCategory,
} from '@lifeos/contracts'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { useOrganizationData } from '@/core/organization/useOrganizationData'
import {
  DOCUMENT_STATUS_LABEL,
  byUpdatedDesc,
  documentStatus,
  matchesSearch,
} from '@/core/organization/organization.logic'
import RecordLinks from '@/core/links/RecordLinks.vue'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import { useToastStore } from '@/core/ui/toast.store'
import { useRecordLink } from '@/core/ui/useRecordLink'
import { todayIn } from '@/core/work/work.logic'
import { env } from '@/core/config/env'
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
  subsectionClass,
} from '@/shared/ui/section.variants'
import { dateText } from '@/shared/lib/format'

/**
 * Documentos com vencimento (ADR-043). Privados por padrão: só a conta que cadastrou lê.
 * Nesta etapa são só metadados; arquivos anexados dependem de Storage (ver IMPLEMENTATION_STATUS).
 */
useOrganizationData()
const organization = useOrganizationStore()
const preferences = usePreferencesStore()
const toast = useToastStore()
const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)

const CATEGORY_LABEL: Record<DocumentCategory, string> = {
  identidade: 'Identidade',
  faculdade: 'Faculdade',
  conducao: 'Condução',
  contrato: 'Contrato',
  recibo: 'Recibo',
  garantia: 'Garantia',
  outro: 'Outro',
}

const query = ref('')
const showTrash = ref(false)
const selectedId = ref<string | null>(null)
const title = ref('')
const category = ref<DocumentCategory>('outro')
const issueDate = ref('')
const expiryDate = ref('')
const reminderDays = ref('')
const holder = ref('')
const notes = ref('')
const listError = ref<string | null>(null)
const formError = ref<string | null>(null)

const today = computed(() => todayIn(timeZone.value))
const selected = computed(
  () => organization.documents.find((item) => item.id === selectedId.value) ?? null,
)

const visible = computed(() =>
  byUpdatedDesc(
    organization.documents.filter(
      (item) =>
        item.state === (showTrash.value ? 'deleted' : 'active') &&
        matchesSearch(item.searchKey, query.value),
    ),
  ),
)

function statusText(item: Document): string {
  const status = documentStatus(item, today.value)
  if (status.kind === 'sem-vencimento') return DOCUMENT_STATUS_LABEL[status.kind]
  if (status.kind === 'vencido')
    return `Vencido há ${status.days} ${status.days === 1 ? 'dia' : 'dias'}`
  if (status.kind === 'vence-em-breve')
    return status.days === 0
      ? 'Vence hoje'
      : `Vence em ${status.days} ${status.days === 1 ? 'dia' : 'dias'}`
  return 'Em dia'
}

const { open: sheetOpen, dirty, dismiss, show, offline } = useDraftSheet(() => draft())

function openSheet(): void {
  listError.value = null
  formError.value = null
  show()
}

async function create(): Promise<void> {
  if (!(await dismiss())) return
  reset()
  openSheet()
}

async function open(item: Document): Promise<void> {
  if (!(await dismiss())) return
  selectedId.value = item.id
  title.value = item.title
  category.value = item.category
  issueDate.value = item.issueDate ?? ''
  expiryDate.value = item.expiryDate ?? ''
  reminderDays.value = item.reminderDays === null ? '' : String(item.reminderDays)
  holder.value = item.holder
  notes.value = item.notes
  openSheet()
}

useRecordLink(
  'documento',
  () => organization.loaded.documents,
  (id) => {
    const item = organization.documents.find((entry) => entry.id === id)
    if (item?.state !== 'active') {
      listError.value = 'Esse documento não está mais na sua conta.'
      return
    }
    void open(item)
  },
)

function reset(): void {
  selectedId.value = null
  title.value = ''
  category.value = 'outro'
  issueDate.value = ''
  expiryDate.value = ''
  reminderDays.value = ''
  holder.value = ''
  notes.value = ''
}

function draft() {
  return {
    title: title.value,
    category: category.value,
    issueDate: issueDate.value || null,
    expiryDate: expiryDate.value || null,
    reminderDays: reminderDays.value === '' ? null : Number(reminderDays.value),
    holder: holder.value,
    notes: notes.value,
  }
}

async function save(): Promise<void> {
  formError.value = null
  const current = selected.value
  const input = draft()
  const ok = current
    ? await organization.updateDocument(current, input)
    : await organization.createDocument(input)
  if (ok) {
    sheetOpen.value = false
    toast.show({ text: current ? 'Documento salvo.' : 'Documento cadastrado.' })
  } else formError.value = organization.actionError
}

async function trash(item: Document): Promise<void> {
  listError.value = null
  await toast.removeWithUndo(item, {
    store: organization,
    list: () => organization.documents,
    remove: () => organization.setDocumentState(item, 'deleted'),
    restore: (latest) => organization.setDocumentState(latest, 'active'),
    removed: `${item.title} foi para a lixeira.`,
    restored: `${item.title} voltou da lixeira.`,
  })
}

async function restore(item: Document): Promise<void> {
  listError.value = null
  if (await organization.setDocumentState(item, 'active'))
    toast.show({ text: `${item.title} voltou da lixeira.` })
  else listError.value = organization.actionError
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Documentos"
      description="Cadastre documentos com vencimento. Você recebe um aviso antes de vencer, na central de avisos."
    />

    <section aria-labelledby="documentos-lista" :class="sectionClass" class="space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="documentos-lista" :class="sectionTitleClass">
          {{ showTrash ? 'Lixeira de documentos' : 'Seus documentos' }} ({{ visible.length }})
        </h2>
        <div class="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" @click="showTrash = !showTrash">
            {{ showTrash ? 'Ver documentos' : 'Ver lixeira' }}
          </Button>
          <Button size="sm" :disabled="!organization.personalReady" @click="create"
            >Novo documento</Button
          >
        </div>
      </div>
      <div class="space-y-1">
        <label for="documentos-busca" class="text-sm font-medium">Buscar</label>
        <input
          id="documentos-busca"
          v-model="query"
          type="search"
          :class="fieldClass"
          placeholder="Título, titular ou observação"
        />
      </div>

      <p v-if="listError" role="alert" class="text-sm text-destructive">{{ listError }}</p>
      <p v-if="organization.error" role="alert" class="text-sm text-destructive">
        {{ organization.error }}
      </p>
      <Skeleton v-else-if="!organization.loaded.documents" label="Carregando documentos…" />
      <p v-else-if="visible.length === 0" :class="emptyClass">
        {{
          showTrash
            ? 'A lixeira de documentos está vazia.'
            : 'Nenhum documento ainda. Toque em Novo documento para cadastrar o primeiro.'
        }}
      </p>
      <ul v-else :class="ruledListClass">
        <li v-for="item in visible" :key="item.id" class="space-y-2 py-4">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <p class="min-w-0 truncate text-sm font-medium">{{ item.title }}</p>
            <span class="text-xs text-muted-foreground">{{ CATEGORY_LABEL[item.category] }}</span>
          </div>
          <p
            class="text-xs"
            :class="
              documentStatus(item, today).kind === 'vencido'
                ? 'text-destructive'
                : 'text-muted-foreground'
            "
          >
            {{ statusText(item)
            }}<template v-if="item.expiryDate">
              · vencimento {{ dateText(item.expiryDate) }}</template
            >
          </p>
          <div class="flex flex-wrap gap-2">
            <template v-if="!showTrash">
              <Button
                variant="outline"
                size="sm"
                :aria-label="`Abrir documento ${item.title}`"
                :disabled="organization.isBusy || !organization.personalReady"
                @click="open(item)"
                >Abrir</Button
              >
              <ActionMenu
                :label="`Mais ações de ${item.title}`"
                :disabled="organization.isBusy || !organization.personalReady"
                :items="[{ label: 'Enviar para a lixeira', icon: Trash2, run: () => trash(item) }]"
              />
            </template>
            <Button
              v-else
              variant="outline"
              size="sm"
              :aria-label="`Restaurar documento ${item.title}`"
              :disabled="organization.isBusy || !organization.personalReady"
              @click="restore(item)"
              >Restaurar</Button
            >
          </div>
        </li>
      </ul>
    </section>

    <FormSheet
      :open="sheetOpen"
      :title="selected ? 'Editar documento' : 'Novo documento'"
      :submit-label="selected ? 'Salvar alterações' : 'Cadastrar documento'"
      :dirty="dirty"
      :busy="organization.isBusy"
      :disabled="!organization.personalReady"
      :offline="offline"
      :error="formError"
      @dismiss="dismiss"
      @submit="save"
    >
      <div class="space-y-1">
        <label for="documento-titulo" class="text-sm font-medium">Título</label>
        <input
          id="documento-titulo"
          v-model="title"
          type="text"
          :class="fieldClass"
          maxlength="200"
          placeholder="Ex.: CNH, seguro do carro"
        />
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="space-y-1">
          <label for="documento-categoria" class="text-sm font-medium">Categoria</label>
          <select id="documento-categoria" v-model="category" :class="fieldClass">
            <option v-for="option in DOCUMENT_CATEGORIES" :key="option" :value="option">
              {{ CATEGORY_LABEL[option] }}
            </option>
          </select>
        </div>
        <div class="space-y-1">
          <label for="documento-titular" class="text-sm font-medium">Responsável (opcional)</label>
          <input
            id="documento-titular"
            v-model="holder"
            type="text"
            :class="fieldClass"
            maxlength="120"
          />
        </div>
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="space-y-1">
          <label for="documento-emissao" class="text-sm font-medium">Emissão (opcional)</label>
          <input id="documento-emissao" v-model="issueDate" type="date" :class="fieldClass" />
        </div>
        <div class="space-y-1">
          <label for="documento-vencimento" class="text-sm font-medium"
            >Vencimento (opcional)</label
          >
          <input id="documento-vencimento" v-model="expiryDate" type="date" :class="fieldClass" />
        </div>
      </div>
      <div class="space-y-1">
        <label for="documento-lembrete" class="text-sm font-medium"
          >Avisar quantos dias antes?</label
        >
        <input
          id="documento-lembrete"
          v-model="reminderDays"
          type="number"
          inputmode="numeric"
          min="0"
          :max="REMINDER_MAX_DAYS"
          :class="fieldClass"
          placeholder="Ex.: 30. Precisa de vencimento."
        />
      </div>
      <div class="space-y-1">
        <label for="documento-observacoes" class="text-sm font-medium">Observações</label>
        <textarea
          id="documento-observacoes"
          v-model="notes"
          :class="areaClass"
          maxlength="2000"
          rows="3"
        />
      </div>
      <p class="text-xs text-muted-foreground">
        Só metadados por enquanto: o arquivo do documento ainda não é anexado.
      </p>
      <!-- Dados da própria conta: vale também para quem só lê o espaço. -->
      <RecordLinks
        v-if="selected"
        :key="`vinculos-${selected.id}`"
        :class="subsectionClass"
        :record="{ kind: 'documents', id: selected.id }"
        :title="selected.title"
        can-edit
      />
    </FormSheet>
  </div>
</template>
