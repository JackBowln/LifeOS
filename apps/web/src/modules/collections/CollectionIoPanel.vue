<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Collection, Item } from '@lifeos/contracts'
import { useOrganizationStore } from '@/core/organization/organization.store'
import {
  DUPLICATE_POLICIES,
  IO_FORMAT_LABEL,
  IO_FORMATS,
  canImport,
  exportItems,
  planImport,
  planTable,
  type DuplicatePolicy,
  type ImportPlan,
  type IoFormat,
} from '@/core/organization/collection-io'
import { readXlsxTable, xlsxTooLarge } from '@/core/organization/xlsx-import'
import { exportXlsx } from '@/core/organization/xlsx-export'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/**
 * Importação e exportação (ADR-042). Exportar leva os itens ativos. Importar mostra o plano
 * antes: se houver erro em qualquer linha, nada é gravado.
 */
const props = defineProps<{ collection: Collection; activeItems: Item[]; canEdit: boolean }>()
const organization = useOrganizationStore()

const plan = ref<ImportPlan | null>(null)
const fileName = ref('')
const policy = ref<DuplicatePolicy>('ignorar')
const feedback = ref<string | null>(null)
const formError = ref<string | null>(null)

const FORMAT_BY_EXTENSION: Record<string, IoFormat> = { csv: 'csv', json: 'json', md: 'md' }

const writable = computed(() =>
  plan.value && canImport(plan.value)
    ? organization.countToWrite(plan.value.rows, policy.value)
    : 0,
)
const duplicates = computed(() => plan.value?.rows.filter((row) => row.duplicate).length ?? 0)
const failedRows = computed(() => plan.value?.rows.filter((row) => row.errors.length > 0) ?? [])

function download(file: { filename: string; mime: string; content: string | Blob }): void {
  const url = URL.createObjectURL(new Blob([file.content], { type: file.mime }))
  const link = document.createElement('a')
  link.href = url
  link.download = file.filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function exportFormat(format: IoFormat): Promise<void> {
  feedback.value = null
  const file =
    format === 'xlsx'
      ? await exportXlsx(props.collection, props.activeItems)
      : exportItems(props.collection, props.activeItems, format, new Date().toISOString())
  download(file)
  feedback.value = `Exportado: ${file.filename}`
}

async function onFile(event: Event): Promise<void> {
  feedback.value = null
  formError.value = null
  plan.value = null
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  fileName.value = file.name
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (extension === 'xlsx') {
    if (xlsxTooLarge(file)) {
      formError.value = 'Use planilhas de até 2 MB.'
      return
    }
    try {
      const table = await readXlsxTable(file)
      plan.value = planTable(
        props.collection.fields,
        table,
        props.activeItems.map((item) => item.title),
      )
    } catch {
      formError.value =
        'Não foi possível ler este .xlsx. Confira se ele não está corrompido nem protegido por senha.'
    }
    return
  }
  const format = FORMAT_BY_EXTENSION[extension]
  if (!format) {
    formError.value = 'Formato não suportado. Use um arquivo .csv, .json, .md ou .xlsx.'
    return
  }
  const text = await file.text()
  plan.value = planImport(
    props.collection.fields,
    text,
    format,
    props.activeItems.map((item) => item.title),
  )
}

function clearImport(): void {
  plan.value = null
  fileName.value = ''
}

async function confirmImport(): Promise<void> {
  if (!plan.value || !canImport(plan.value)) return
  formError.value = null
  const count = writable.value
  const ok = await organization.importItems(props.collection, plan.value.rows, policy.value)
  if (ok) {
    feedback.value = `${count} ${count === 1 ? 'item importado' : 'itens importados'}.`
    clearImport()
  } else formError.value = organization.actionError
}
</script>

<template>
  <section
    aria-labelledby="colecao-io"
    class="space-y-4 rounded-lg border border-border bg-card p-5"
  >
    <h2 id="colecao-io" class="text-base font-semibold">Importar e exportar</h2>

    <div class="space-y-2">
      <p class="text-sm font-medium">Exportar itens ativos</p>
      <div class="flex flex-wrap gap-2">
        <Button
          v-for="format in IO_FORMATS"
          :key="format"
          variant="outline"
          size="sm"
          @click="exportFormat(format)"
        >
          {{ IO_FORMAT_LABEL[format] }}
        </Button>
      </div>
      <p class="text-xs text-muted-foreground">
        CSV sai em UTF-8 com proteção contra fórmulas. O JSON traz o schema da coleção. O XLSX tem
        uma planilha, com o texto como está no CSV.
      </p>
    </div>

    <div v-if="canEdit" class="space-y-2 border-t border-border pt-4">
      <label for="colecao-arquivo" class="text-sm font-medium"
        >Importar arquivo (CSV, JSON, Markdown ou XLSX)</label
      >
      <input
        id="colecao-arquivo"
        type="file"
        accept=".csv,.json,.md,.xlsx,text/csv,application/json,text/markdown,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        class="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-card file:px-3 file:py-2"
        @change="onFile"
      />
      <p class="text-xs text-muted-foreground">
        Colunas são reconhecidas pelo nome do campo ou do rótulo. A coluna "Título" é obrigatória.
      </p>
    </div>

    <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
    <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>

    <div v-if="plan" class="space-y-3 rounded-md border border-border p-4">
      <p class="text-sm font-medium">Prévia de {{ fileName }}</p>
      <p v-if="plan.fatal" role="alert" class="text-sm text-destructive">{{ plan.fatal }}</p>
      <template v-else>
        <p class="text-sm">
          {{ plan.rows.length }} linhas lidas · {{ failedRows.length }} com erro ·
          {{ duplicates }} já existem
        </p>
        <p v-if="plan.unmatched.length" class="text-sm text-muted-foreground">
          Colunas ignoradas (sem campo correspondente): {{ plan.unmatched.join(', ') }}
        </p>
        <ul
          v-if="failedRows.length"
          class="space-y-1 text-sm text-destructive"
          aria-label="Linhas com erro"
        >
          <li v-for="row in failedRows.slice(0, 20)" :key="row.line">
            Linha {{ row.line }}: {{ row.errors.join('; ') }}
          </li>
        </ul>
        <p v-if="failedRows.length" role="alert" class="text-sm text-destructive">
          Nada será importado enquanto houver erro. Corrija o arquivo e envie de novo.
        </p>
        <div class="space-y-1">
          <label for="importar-duplicados" class="text-sm font-medium"
            >Itens com título já existente</label
          >
          <select id="importar-duplicados" v-model="policy" :class="fieldClass">
            <option v-for="option in DUPLICATE_POLICIES" :key="option" :value="option">
              {{ option === 'criar' ? 'Criar mesmo assim' : 'Ignorar os repetidos' }}
            </option>
          </select>
        </div>
        <div class="flex flex-wrap gap-2">
          <Button
            :disabled="
              !canImport(plan) ||
              writable === 0 ||
              organization.isBusy ||
              !organization.workspaceReady
            "
            @click="confirmImport"
          >
            Importar {{ writable }} {{ writable === 1 ? 'item' : 'itens' }}
          </Button>
          <Button
            variant="ghost"
            :disabled="organization.isBusy || !organization.workspaceReady"
            @click="clearImport"
            >Descartar prévia</Button
          >
        </div>
      </template>
    </div>
  </section>
</template>
