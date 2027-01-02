<script setup lang="ts">
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import {
  TRANSACTION_CATEGORY_MAX,
  TRANSACTION_KINDS,
  type TransactionKind,
} from '@lifeos/contracts'
import {
  planStatement,
  readStatement,
  unsignedKindOf,
  type Statement,
  type StatementColumns,
  type StatementField,
} from '@/core/finance/finance-import'
import { KIND_LABEL } from '@/core/finance/finance.logic'
import { useFinanceStore } from '@/core/finance/finance.store'
import { decodeText, parseCsv } from '@/core/organization/csv'
import { readXlsxTable, xlsxTooLarge } from '@/core/organization/xlsx-import'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { ruledListClass } from '@/shared/ui/section.variants'

/** Importar um extrato (ADR-168): escolher as colunas, conferir linha a linha e só então gravar. */
defineProps<{ categoryListId: string; money: (cents: number) => string }>()
const emit = defineEmits<{ saved: [date: string] }>()
const store = useFinanceStore()
const toast = useToastStore()

const FIELDS: { id: StatementField; label: string }[] = [
  { id: 'date', label: 'Data' },
  { id: 'amount', label: 'Valor' },
  { id: 'description', label: 'Descrição' },
  { id: 'category', label: 'Categoria (opcional)' },
]

const statement = shallowRef<Statement | null>(null)
const columns = reactive<StatementColumns>({ date: -1, amount: -1, description: -1, category: -1 })
const unsigned = ref<TransactionKind>('despesa')
const category = ref('')
/** Linhas marcadas para gravar. */
const chosen = ref<number[]>([])
const problem = ref<string | null>(null)

const {
  open: isOpen,
  dirty,
  dismiss,
  show,
  offline,
} = useDraftSheet(() => statement.value !== null)

function open(): void {
  clear()
  category.value = 'Outros'
  show()
}

function clear(): void {
  statement.value = null
  problem.value = null
}

const plan = computed(() =>
  statement.value && columns.date >= 0 && columns.amount >= 0 && columns.description >= 0
    ? planStatement(
        statement.value,
        columns,
        { unsigned: unsigned.value, category: category.value },
        store.transactions,
      )
    : null,
)
watch([statement, () => columns.amount], () => {
  if (statement.value) unsigned.value = unsignedKindOf(statement.value, columns.amount)
})
// O que parece repetido começa desmarcado. Trocar uma coluna ou o sinal refaz a leitura e a escolha;
// digitar a categoria ou receber outro lançamento não muda o que a pessoa já marcou.
watch(
  [statement, unsigned, () => columns.date, () => columns.amount, () => columns.description],
  () => {
    chosen.value = (plan.value?.entries ?? [])
      .filter(({ duplicate }) => !duplicate)
      .map(({ line }) => line)
  },
)
const selected = computed(() =>
  (plan.value?.entries ?? []).filter(({ line }) => chosen.value.includes(line)),
)
const countText = (count: number) => `${count} ${count === 1 ? 'lançamento' : 'lançamentos'}`
const dateText = (date: string) => date.split('-').reverse().join('/')

async function readFile(event: Event): Promise<void> {
  clear()
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (!['xlsx', 'csv'].includes(extension))
    problem.value = 'Formato não suportado. Use um arquivo .csv ou .xlsx.'
  else if (xlsxTooLarge(file)) problem.value = 'Use arquivos de até 2 MB.'
  else
    try {
      const result = readStatement(
        extension === 'xlsx'
          ? await readXlsxTable(file)
          : parseCsv(decodeText(await file.arrayBuffer())),
      )
      if (typeof result === 'string') problem.value = result
      else {
        Object.assign(columns, result.columns)
        statement.value = result
      }
    } catch {
      problem.value =
        'Não foi possível ler este arquivo. Confira se ele não está corrompido nem protegido por senha.'
    }
  // Escolher o mesmo arquivo de novo, depois de corrigido, precisa disparar outra leitura.
  input.value = ''
}

async function confirm(): Promise<void> {
  problem.value = null
  const drafts = selected.value.map(({ draft }) => draft)
  if (!(await store.importTransactions(drafts))) {
    problem.value = store.actionError
    return
  }
  isOpen.value = false
  toast.show({
    text: `${countText(drafts.length)} ${drafts.length === 1 ? 'importado' : 'importados'}.`,
  })
  emit(
    'saved',
    drafts
      .map(({ date }) => date)
      .sort()
      .at(-1)!,
  )
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    title="Importar extrato"
    :submit-label="`Importar ${countText(selected.length)}`"
    wide
    :dirty="dirty"
    :busy="store.isBusy"
    :disabled="selected.length === 0"
    :offline="offline"
    :error="problem"
    @dismiss="dismiss"
    @submit="confirm"
  >
    <div class="space-y-1">
      <label for="extrato-arquivo" class="block text-sm font-medium">Arquivo (CSV ou XLSX)</label>
      <input
        id="extrato-arquivo"
        type="file"
        accept=".csv,.xlsx"
        :disabled="store.isBusy"
        aria-describedby="extrato-arquivo-ajuda"
        class="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-card file:px-3 file:py-2"
        @change="readFile"
      />
      <p id="extrato-arquivo-ajuda" class="text-xs text-muted-foreground">
        O arquivo é lido no seu aparelho e não é enviado. Nada é salvo antes de você confirmar.
      </p>
    </div>

    <template v-if="statement">
      <fieldset class="space-y-3">
        <legend class="text-sm font-medium">Qual coluna é cada coisa?</legend>
        <div class="grid grid-cols-2 gap-3">
          <div v-for="field in FIELDS" :key="field.id" class="min-w-0 space-y-1">
            <label :for="`extrato-${field.id}`" class="text-sm">{{ field.label }}</label>
            <select
              :id="`extrato-${field.id}`"
              v-model="columns[field.id]"
              :class="fieldClass"
              class="w-full"
            >
              <option :value="-1">
                {{ field.id === 'category' ? 'Nenhuma' : 'Escolha a coluna' }}
              </option>
              <option v-for="(title, index) in statement.titles" :key="index" :value="index">
                {{ title }}
              </option>
            </select>
          </div>
          <div class="min-w-0 space-y-1">
            <label for="extrato-sinal" class="text-sm">Valor sem sinal de menos é</label>
            <select id="extrato-sinal" v-model="unsigned" :class="fieldClass" class="w-full">
              <option v-for="kind in TRANSACTION_KINDS" :key="kind" :value="kind">
                {{ KIND_LABEL[kind] }}
              </option>
            </select>
          </div>
          <div class="min-w-0 space-y-1">
            <label for="extrato-categoria-padrao" class="text-sm">Categoria quando faltar</label>
            <input
              id="extrato-categoria-padrao"
              v-model="category"
              type="text"
              :maxlength="TRANSACTION_CATEGORY_MAX"
              :list="categoryListId"
              :class="fieldClass"
              class="w-full"
            />
          </div>
        </div>
      </fieldset>

      <p v-if="!plan" role="status" class="text-sm text-muted-foreground">
        Escolha as colunas de data, valor e descrição para ver a prévia.
      </p>
      <div v-else role="group" aria-labelledby="extrato-previa" class="space-y-3">
        <h3 id="extrato-previa" class="font-medium">Confira antes de salvar</h3>
        <p role="status" class="text-sm text-muted-foreground">
          {{ countText(plan.entries.length) }} para importar, {{ plan.errors.length }}
          {{ plan.errors.length === 1 ? 'linha com erro' : 'linhas com erro' }}. Nada foi salvo
          ainda.
        </p>
        <template v-if="plan.errors.length">
          <h4 class="text-sm font-medium">Linhas com erro, que ficam de fora</h4>
          <ul aria-label="Linhas com erro" :class="ruledListClass" class="text-sm">
            <li v-for="item in plan.errors" :key="item.line" class="py-2 wrap-anywhere">
              Linha {{ item.line }}: {{ item.source }}
              <span class="block text-xs text-destructive">{{ item.reason }}</span>
            </li>
          </ul>
        </template>
        <ul
          v-if="plan.entries.length"
          aria-label="Lançamentos lidos"
          :class="ruledListClass"
          class="text-sm"
        >
          <li v-for="{ line, draft, duplicate } in plan.entries" :key="line">
            <label class="flex items-start gap-3 py-3">
              <input
                v-model="chosen"
                type="checkbox"
                :value="line"
                class="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span class="min-w-0 flex-1 wrap-anywhere">
                <span class="font-medium">{{ draft.description }}</span>
                <span class="block text-xs text-muted-foreground">
                  Linha {{ line }} · {{ dateText(draft.date) }} · {{ draft.category }} ·
                  {{ KIND_LABEL[draft.kind] }}
                </span>
                <span v-if="duplicate" class="block text-xs">
                  Pode ser repetido. {{ duplicate }} Marque para importar mesmo assim.
                </span>
              </span>
              <span class="shrink-0"
                >{{ draft.kind === 'receita' ? '+' : '−' }} {{ money(draft.amountCents) }}</span
              >
            </label>
          </li>
        </ul>
      </div>
    </template>
  </FormSheet>
</template>
