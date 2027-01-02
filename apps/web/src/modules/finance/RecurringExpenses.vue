<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { CirclePause, CirclePlay, CircleStop, Pencil, SkipForward } from 'lucide-vue-next'
import {
  RECURRING_MONTHS,
  RECURRING_REMINDER_MAX_DAYS,
  type RecurringExpense,
  type RecurringStatus,
} from '@lifeos/contracts'
import { env } from '@/core/config/env'
import { useFinanceStore } from '@/core/finance/finance.store'
import {
  RECURRING_LABEL,
  centsToAmountText,
  dueFrom,
  followingDue,
  parseAmountToCents,
  sortRecurring,
} from '@/core/finance/finance.logic'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import { todayIn } from '@/core/work/work.logic'
import { formatMoney } from '@/shared/lib/format'
import ActionMenu from '@/shared/ui/ActionMenu.vue'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'

/** Contas fixas e assinaturas (ADR-167): avisam, e cada lançamento depende de confirmação. */
defineProps<{ categoryListId: string }>()
const emit = defineEmits<{ saved: [date: string] }>()

const store = useFinanceStore()
const toast = useToastStore()
const preferences = usePreferencesStore()
const today = () => todayIn(preferences.prefs.timeZone || env.defaultTimeZone)
const money = (cents: number) =>
  formatMoney(cents, preferences.prefs.currency, preferences.prefs.locale)
const dateText = (date: string) => date.split('-').reverse().join('/')

const rows = computed(() => sortRecurring(store.recurring ?? []))
const listError = ref<string | null>(null)

function dueText({ status, nextDue }: RecurringExpense): string {
  if (status === 'paused') return 'Pausada'
  if (status === 'ended') return 'Encerrada'
  return `${nextDue < today() ? 'Venceu' : 'Vence'} em ${dateText(nextDue)}`
}

// ---------- Criar e editar ----------

const editing = shallowRef<RecurringExpense | null>(null)
const amount = ref('')
const everyMonths = ref<RecurringExpense['everyMonths']>(1)
const description = ref('')
const category = ref('')
const nextDue = ref('')
const reminderDays = ref<number | ''>(3)
const problem = ref<string | null>(null)
const form = useDraftSheet(() => [
  amount.value,
  everyMonths.value,
  description.value,
  category.value,
  nextDue.value,
  reminderDays.value,
])

function write(expense: RecurringExpense | null = null): void {
  editing.value = expense
  amount.value = expense ? centsToAmountText(expense.amountCents) : ''
  everyMonths.value = expense?.everyMonths ?? 1
  description.value = expense?.description ?? ''
  category.value = expense?.category ?? ''
  nextDue.value = expense?.nextDue ?? ''
  reminderDays.value = expense?.reminderDays ?? 3
  problem.value = null
  form.show()
}

async function save(): Promise<void> {
  problem.value = null
  const amountCents = parseAmountToCents(amount.value)
  if (amountCents === null) problem.value = 'Informe o valor, por exemplo 25,90.'
  else if (!nextDue.value) problem.value = 'Informe o próximo vencimento.'
  if (problem.value) return
  const ok = await store.saveRecurring(editing.value, {
    amountCents,
    everyMonths: everyMonths.value,
    description: description.value,
    category: category.value,
    nextDue: nextDue.value,
    reminderDays: reminderDays.value,
  })
  if (!ok) {
    problem.value = store.actionError
    return
  }
  form.open.value = false
  toast.show({
    text: editing.value ? 'Despesa recorrente atualizada.' : 'Despesa recorrente salva.',
  })
}

// ---------- Registrar o período ----------

const registering = shallowRef<RecurringExpense | null>(null)
const paidAmount = ref('')
const paidDate = ref('')
const register = useDraftSheet(() => [paidAmount.value, paidDate.value])

function askRegister(expense: RecurringExpense): void {
  registering.value = expense
  paidAmount.value = centsToAmountText(expense.amountCents)
  paidDate.value = expense.nextDue
  problem.value = null
  register.show()
}

async function confirmRegister(): Promise<void> {
  const expense = registering.value
  if (!expense) return
  problem.value = null
  const amountCents = parseAmountToCents(paidAmount.value)
  if (amountCents === null) problem.value = 'Informe o valor, por exemplo 25,90.'
  else if (!paidDate.value) problem.value = 'Informe a data.'
  if (problem.value) return
  const ok = await store.registerRecurring(expense, {
    kind: 'despesa',
    amountCents,
    date: paidDate.value,
    category: expense.category,
    description: expense.description,
  })
  if (!ok) {
    problem.value = store.actionError
    return
  }
  register.open.value = false
  toast.show({
    text: `Lançamento registrado. Próximo vencimento: ${dateText(followingDue(expense))}.`,
  })
  emit('saved', paidDate.value)
}

// ---------- Menu ----------

async function act(action: () => Promise<boolean>, text: string): Promise<void> {
  listError.value = null
  if (await action()) toast.show({ text })
  else listError.value = store.actionError
}

function setStatus(expense: RecurringExpense, status: RecurringStatus): Promise<void> {
  const date = today()
  const text = {
    active: `${expense.description} voltou a valer. Próximo vencimento: ${dateText(dueFrom(expense, date))}.`,
    paused: `${expense.description} em pausa, sem avisos.`,
    ended: `${expense.description} encerrada. Os lançamentos já feitos continuam.`,
  }[status]
  return act(() => store.setRecurringStatus(expense, status, date), text)
}

function actionsOf(expense: RecurringExpense) {
  const edit = { label: 'Editar', icon: Pencil, run: () => write(expense) }
  const resume = { label: 'Retomar', icon: CirclePlay, run: () => setStatus(expense, 'active') }
  const end = { label: 'Encerrar', icon: CircleStop, run: () => setStatus(expense, 'ended') }
  if (expense.status === 'ended') return [resume]
  if (expense.status === 'paused') return [edit, resume, end]
  return [
    edit,
    {
      label: 'Pular este vencimento',
      icon: SkipForward,
      run: () =>
        act(
          () => store.skipRecurring(expense),
          `Nada foi lançado. Próximo vencimento: ${dateText(followingDue(expense))}.`,
        ),
    },
    { label: 'Pausar', icon: CirclePause, run: () => setStatus(expense, 'paused') },
    end,
  ]
}
</script>

<template>
  <section aria-labelledby="financas-recorrentes-titulo" :class="sectionClass" class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="financas-recorrentes-titulo" :class="sectionTitleClass">Despesas recorrentes</h2>
      <Button
        v-if="store.recurring"
        variant="outline"
        size="sm"
        :disabled="!store.ready"
        @click="write()"
        >Nova recorrente</Button
      >
    </div>
    <p v-if="store.recurringError" role="alert" class="text-sm text-destructive">
      As despesas recorrentes não estão disponíveis agora.
    </p>
    <template v-else-if="store.recurring">
      <p class="text-sm text-muted-foreground">
        O app avisa e não paga nada. O lançamento só entra quando você confirma.
      </p>
      <p v-if="listError" role="alert" class="text-sm text-destructive">{{ listError }}</p>
      <ul v-if="rows.length" :class="ruledListClass" class="text-sm">
        <li
          v-for="expense in rows"
          :key="expense.id"
          class="flex flex-wrap items-center justify-between gap-2 py-2"
        >
          <span class="min-w-0 wrap-anywhere">
            <span class="font-medium">{{ expense.description }}</span>
            <span class="block text-xs text-muted-foreground">
              {{ dueText(expense) }} · {{ RECURRING_LABEL[expense.everyMonths] }} ·
              {{ expense.category }}
            </span>
          </span>
          <span class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{{ money(expense.amountCents) }}</span>
            <Button
              v-if="expense.status === 'active'"
              variant="ghost"
              size="sm"
              :disabled="store.isBusy"
              :aria-label="`Registrar: ${expense.description}`"
              @click="askRegister(expense)"
            >
              Registrar
            </Button>
            <ActionMenu
              :label="`Mais ações de ${expense.description}, recorrente`"
              :disabled="store.isBusy"
              :items="actionsOf(expense)"
            />
          </span>
        </li>
      </ul>
      <p v-else :class="emptyClass">Nenhuma conta fixa ou assinatura ainda.</p>
    </template>

    <FormSheet
      :open="form.open.value"
      :title="editing ? 'Editar despesa recorrente' : 'Nova despesa recorrente'"
      submit-label="Salvar recorrente"
      :dirty="form.dirty.value"
      :busy="store.isBusy"
      :disabled="!store.ready"
      :offline="form.offline.value"
      :error="problem"
      @dismiss="form.dismiss"
      @submit="save"
    >
      <div class="grid grid-cols-2 gap-3">
        <div class="space-y-1">
          <label for="recorrente-valor" class="text-sm font-medium"
            >Valor ({{ preferences.prefs.currency }})</label
          >
          <input
            id="recorrente-valor"
            v-model="amount"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            placeholder="0,00"
            :class="fieldClass"
          />
        </div>
        <div class="space-y-1">
          <label for="recorrente-periodo" class="text-sm font-medium">Repete</label>
          <select id="recorrente-periodo" v-model="everyMonths" :class="fieldClass">
            <option v-for="months in RECURRING_MONTHS" :key="months" :value="months">
              {{ RECURRING_LABEL[months] }}
            </option>
          </select>
        </div>
      </div>
      <div class="space-y-1">
        <label for="recorrente-descricao" class="text-sm font-medium">Descrição</label>
        <input
          id="recorrente-descricao"
          v-model="description"
          type="text"
          maxlength="200"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="recorrente-categoria" class="text-sm font-medium">Categoria</label>
        <input
          id="recorrente-categoria"
          v-model="category"
          type="text"
          maxlength="40"
          :list="categoryListId"
          :class="fieldClass"
        />
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="space-y-1">
          <label for="recorrente-vencimento" class="text-sm font-medium">Próximo vencimento</label>
          <input id="recorrente-vencimento" v-model="nextDue" type="date" :class="fieldClass" />
        </div>
        <div class="space-y-1">
          <label for="recorrente-aviso" class="text-sm font-medium"
            >Avisar quantos dias antes</label
          >
          <input
            id="recorrente-aviso"
            v-model.number="reminderDays"
            type="number"
            min="0"
            :max="RECURRING_REMINDER_MAX_DAYS"
            :class="fieldClass"
          />
        </div>
      </div>
    </FormSheet>

    <FormSheet
      :open="register.open.value"
      :title="`Registrar ${registering?.description ?? ''}`"
      submit-label="Registrar lançamento"
      :dirty="register.dirty.value"
      :busy="store.isBusy"
      :disabled="!store.ready"
      :offline="register.offline.value"
      :error="problem"
      @dismiss="register.dismiss"
      @submit="confirmRegister"
    >
      <p v-if="registering" class="text-sm text-muted-foreground">
        Vencimento de {{ dateText(registering.nextDue) }}. Entra como despesa em
        {{ registering.category }}. Nenhum pagamento é feito.
      </p>
      <div class="grid grid-cols-2 gap-3">
        <div class="space-y-1">
          <label for="recorrente-pago" class="text-sm font-medium"
            >Valor ({{ preferences.prefs.currency }})</label
          >
          <input
            id="recorrente-pago"
            v-model="paidAmount"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            :class="fieldClass"
          />
        </div>
        <div class="space-y-1">
          <label for="recorrente-data" class="text-sm font-medium">Data</label>
          <input id="recorrente-data" v-model="paidDate" type="date" :class="fieldClass" />
        </div>
      </div>
    </FormSheet>
  </section>
</template>
