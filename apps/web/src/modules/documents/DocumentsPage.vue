<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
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
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useRecordLink } from '@/core/ui/useRecordLink'
import { todayIn } from '@/core/work/work.logic'
import { env } from '@/core/config/env'
import PageHeader from '@/shared/ui/PageHeader.vue'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'

/**
 * Documentos com vencimento (ADR-043). Privados por padrão: só a conta que cadastrou lê.
 * Nesta etapa são só metadados; arquivos anexados dependem de Storage (ver IMPLEMENTATION_STATUS).
 */
useOrganizationData()
const organization = useOrganizationStore()
const preferences = usePreferencesStore()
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
const feedback = ref<string | null>(null)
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

function open(item: Document): void {
  selectedId.value = item.id
  title.value = item.title
  category.value = item.category
  issueDate.value = item.issueDate ?? ''
  expiryDate.value = item.expiryDate ?? ''
  reminderDays.value = item.reminderDays === null ? '' : String(item.reminderDays)
  holder.value = item.holder
  notes.value = item.notes
  feedback.value = null
  formError.value = null
}

useRecordLink(
  'documento',
  () => organization.loaded.documents,
  (id) => {
    const item = organization.documents.find((entry) => entry.id === id)
    if (item?.state !== 'active') {
      formError.value = 'Esse documento não está mais na sua conta.'
      return
    }
    open(item)
    void nextTick(() => document.getElementById('documento-titulo')?.focus())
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
  formError.value = null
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
  feedback.value = null
  formError.value = null
  const current = selected.value
  const input = draft()
  const ok = current
    ? await organization.updateDocument(current, input)
    : await organization.createDocument(input)
  if (ok) {
    feedback.value = current ? 'Documento salvo.' : 'Documento cadastrado.'
    if (!current) reset()
  } else formError.value = organization.actionError
}

async function changeState(item: Document, state: 'active' | 'deleted'): Promise<void> {
  feedback.value = null
  const ok = await organization.setDocumentState(item, state)
  if (ok) {
    feedback.value =
      state === 'deleted' ? 'Documento enviado para a lixeira.' : 'Documento restaurado.'
    if (selectedId.value === item.id) reset()
  } else formError.value = organization.actionError
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Documentos"
      description="Cadastre documentos com vencimento. Você recebe um aviso antes de vencer, na central de avisos."
    />

    <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section aria-labelledby="documentos-lista" :class="sectionClass" class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="documentos-lista" :class="sectionTitleClass">
            {{ showTrash ? 'Lixeira de documentos' : 'Seus documentos' }} ({{ visible.length }})
          </h2>
          <div class="flex flex-wrap gap-2">
            <Button variant="ghost" size="sm" @click="showTrash = !showTrash">
              {{ showTrash ? 'Ver documentos' : 'Ver lixeira' }}
            </Button>
            <Button size="sm" @click="reset">Novo documento</Button>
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

        <p v-if="organization.error" role="alert" class="text-sm text-destructive">
          {{ organization.error }}
        </p>
        <Skeleton v-else-if="!organization.loaded.documents" label="Carregando documentos…" />
        <p v-else-if="visible.length === 0" :class="emptyClass">
          {{
            showTrash
              ? 'A lixeira de documentos está vazia.'
              : 'Nenhum documento ainda. Cadastre o primeiro ao lado.'
          }}
        </p>
        <ul v-else :class="ruledListClass">
          <li
            v-for="item in visible"
            :key="item.id"
            class="space-y-2 px-3 py-4"
            :class="selectedId === item.id ? 'bg-accent text-accent-foreground' : ''"
          >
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
              }}<template v-if="item.expiryDate"> · vencimento {{ item.expiryDate }}</template>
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
                <Button
                  variant="ghost"
                  size="sm"
                  :aria-label="`Enviar para a lixeira: ${item.title}`"
                  :disabled="organization.isBusy || !organization.personalReady"
                  @click="changeState(item, 'deleted')"
                  >Lixeira</Button
                >
              </template>
              <Button
                v-else
                variant="outline"
                size="sm"
                :aria-label="`Restaurar documento ${item.title}`"
                :disabled="organization.isBusy || !organization.personalReady"
                @click="changeState(item, 'active')"
                >Restaurar</Button
              >
            </div>
          </li>
        </ul>
      </section>

      <section aria-labelledby="documentos-editor" :class="sectionClass" class="space-y-4">
        <h2 id="documentos-editor" :class="sectionTitleClass">
          {{ selected ? 'Editar documento' : 'Novo documento' }}
        </h2>
        <form class="grid gap-3" novalidate @submit.prevent="save">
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
              <label for="documento-titular" class="text-sm font-medium"
                >Responsável (opcional)</label
              >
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
              <input
                id="documento-vencimento"
                v-model="expiryDate"
                type="date"
                :class="fieldClass"
              />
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
          <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
          <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>
          <p class="text-xs text-muted-foreground">
            Só metadados por enquanto: o arquivo do documento ainda não é anexado.
          </p>
          <div>
            <Button
              type="submit"
              :busy="organization.isBusy"
              :disabled="!organization.personalReady"
              >{{ selected ? 'Salvar alterações' : 'Cadastrar documento' }}</Button
            >
          </div>
        </form>
      </section>
    </div>
  </div>
</template>
