<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { SCHEDULE_NAME_MAX, type ScheduleEntry } from '@lifeos/contracts'
import { parseCsv } from '@/core/organization/csv'
import { readXlsxTable, xlsxTooLarge } from '@/core/organization/xlsx-import'
import { KIND_LABEL, periodText } from '@/core/schedule/schedule.logic'
import { planSchedule, type SchedulePlan } from '@/core/schedule/schedule-import'
import { useScheduleStore } from '@/core/schedule/schedule.store'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import { ruledListClass } from '@/shared/ui/section.variants'

/**
 * Importar folgas de um texto ou de uma planilha (ADR-123). Mostra o que foi entendido e só grava
 * depois da confirmação. Tudo entra como período de quem importa.
 */
const props = defineProps<{ mine: ScheduleEntry[]; personName: string; today: string }>()
const store = useScheduleStore()
const spaces = useSpacesStore()
const toast = useToastStore()

const text = ref('')
const plan = ref<SchedulePlan | null>(null)
/** Linhas marcadas para gravar. */
const chosen = ref<number[]>([])
const problem = ref<string | null>(null)
const name = ref('')

const {
  open: isOpen,
  dirty,
  dismiss,
  show: showSheet,
  offline,
} = useDraftSheet(() => [text.value, plan.value !== null, name.value])
// O que foi lido é do espaço em que a folha abriu: trocar de espaço não pode gravá-lo no novo.
watch(
  () => spaces.activeSpace?.id,
  () => (isOpen.value = false),
)

function open(): void {
  if (isOpen.value) return
  clear()
  text.value = ''
  name.value = props.personName
  showSheet()
}

const selected = computed(() =>
  (plan.value?.periods ?? []).filter((period) => chosen.value.includes(period.line)),
)
const countText = (count: number) => `${count} ${count === 1 ? 'período' : 'períodos'}`

function show(table: string[][]): void {
  const result = planSchedule(table, props.today, name.value, props.mine)
  if (typeof result === 'string') {
    problem.value = result
    return
  }
  plan.value = result
  chosen.value = result.periods
    .filter((period) => !period.duplicate && !period.other)
    .map((period) => period.line)
}

function clear(): void {
  plan.value = null
  chosen.value = []
  problem.value = null
}

function readText(): void {
  clear()
  // Copiado de uma planilha, o texto vem separado por tabulações.
  show(text.value.split(/\r?\n/).map((line) => line.split('\t')))
}

async function readFile(event: Event): Promise<void> {
  clear()
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (!['xlsx', 'csv', 'txt'].includes(extension))
    problem.value = 'Formato não suportado. Use um arquivo .xlsx, .csv ou .txt.'
  else if (xlsxTooLarge(file)) problem.value = 'Use arquivos de até 2 MB.'
  else
    try {
      if (extension === 'xlsx') show(await readXlsxTable(file))
      else if (extension === 'csv') show(parseCsv(await file.text()))
      else show((await file.text()).split(/\r?\n/).map((line) => [line]))
    } catch {
      problem.value =
        'Não foi possível ler este arquivo. Confira se ele não está corrompido nem protegido por senha.'
    }
  // Escolher o mesmo arquivo de novo, depois de corrigido, precisa disparar outra leitura.
  input.value = ''
}

async function confirm(): Promise<void> {
  problem.value = null
  const count = selected.value.length
  const ok = await store.importPeriods(
    selected.value.map(({ kind, startDate, endDate, note }) => ({
      kind,
      startDate,
      endDate,
      note,
      personName: name.value,
    })),
  )
  if (!ok) {
    problem.value = store.actionError
    return
  }
  isOpen.value = false
  toast.show({ text: `${countText(count)} ${count === 1 ? 'importado' : 'importados'}.` })
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    title="Importar folgas"
    :submit-label="plan ? `Registrar ${countText(selected.length)}` : 'Ler o texto'"
    :dirty="dirty"
    :busy="store.isBusy"
    :disabled="plan ? selected.length === 0 : text.trim() === ''"
    :offline="offline"
    :error="problem"
    @dismiss="dismiss"
    @submit="plan ? confirm() : readText()"
  >
    <p class="text-sm text-muted-foreground">
      Escreva um período por linha, como “Folga de 24/12 a 26/12”. Sem tipo escrito, conta como
      folga. Tudo entra como seu: cada pessoa importa as próprias.
    </p>
    <div class="space-y-1">
      <label for="folgas-importar-nome" class="text-sm font-medium">Seu nome neste espaço</label>
      <input
        id="folgas-importar-nome"
        v-model="name"
        type="text"
        :maxlength="SCHEDULE_NAME_MAX"
        :class="fieldClass"
        @input="clear"
      />
    </div>
    <div class="space-y-1">
      <label for="folgas-texto" class="text-sm font-medium">Texto com as folgas</label>
      <textarea id="folgas-texto" v-model="text" :class="areaClass" rows="4" @input="clear" />
    </div>
    <div class="space-y-1">
      <label for="folgas-arquivo" class="block text-sm font-medium">
        Ou escolha um arquivo (XLSX, CSV ou TXT)
      </label>
      <input
        id="folgas-arquivo"
        type="file"
        accept=".xlsx,.csv,.txt"
        :disabled="store.isBusy"
        aria-describedby="folgas-arquivo-ajuda"
        class="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-card file:px-3 file:py-2"
        @change="readFile"
      />
      <p id="folgas-arquivo-ajuda" class="text-xs text-muted-foreground">
        Colunas reconhecidas: Início (obrigatória), Fim, Tipo, Nome e Nota. O arquivo é lido no seu
        aparelho e não é enviado.
      </p>
    </div>

    <div v-if="plan" role="group" aria-labelledby="folgas-previa" class="space-y-3">
      <h3 id="folgas-previa" class="font-medium">Confira antes de salvar</h3>
      <p role="status" class="text-sm text-muted-foreground">
        {{ countText(plan.periods.length) }}
        {{ plan.periods.length === 1 ? 'entendido' : 'entendidos' }}, {{ plan.unread.length }}
        {{ plan.unread.length === 1 ? 'linha não reconhecida' : 'linhas não reconhecidas' }}. Nada
        foi salvo ainda.
      </p>
      <ul
        v-if="plan.periods.length > 0"
        aria-label="Períodos entendidos"
        :class="ruledListClass"
        class="text-sm"
      >
        <li v-for="period in plan.periods" :key="period.line" class="py-3">
          <label class="flex items-start gap-3">
            <input
              v-model="chosen"
              type="checkbox"
              :value="period.line"
              class="mt-0.5 size-4 shrink-0 accent-primary"
            />
            <span class="min-w-0 break-words">
              <span class="font-medium">{{ KIND_LABEL[period.kind] }}</span>, {{ periodText(period)
              }}<template v-if="period.note">: {{ period.note }}</template>
              <span class="block text-xs text-muted-foreground">
                Linha {{ period.line }}: {{ period.source }}
              </span>
              <span v-if="period.other" class="block text-xs">
                Nome escrito: {{ period.person }}. Marque só se for você.
              </span>
              <span v-if="period.duplicate" class="block text-xs">Já registrado ou repetido.</span>
            </span>
          </label>
        </li>
      </ul>
      <template v-if="plan.unread.length > 0">
        <h4 class="text-sm font-medium">Linhas não reconhecidas</h4>
        <ul aria-label="Linhas não reconhecidas" :class="ruledListClass" class="text-sm">
          <li v-for="line in plan.unread" :key="line.line" class="break-words py-2">
            Linha {{ line.line }}: {{ line.source }}
            <span class="block text-xs text-destructive">{{ line.reason }}</span>
          </li>
        </ul>
      </template>
    </div>
  </FormSheet>
</template>
