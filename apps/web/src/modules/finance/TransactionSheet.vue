<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { TRANSACTION_KINDS, type Transaction, type TransactionKind } from '@lifeos/contracts'
import { KIND_LABEL, centsToAmountText, parseAmountToCents } from '@/core/finance/finance.logic'
import { useFinanceStore } from '@/core/finance/finance.store'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { env } from '@/core/config/env'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import { todayIn } from '@/core/work/work.logic'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** Registra ou edita um lançamento, com o valor primeiro (LIFE-103). */
defineProps<{ categoryListId: string }>()
const emit = defineEmits<{ saved: [date: string] }>()

const store = useFinanceStore()
const toast = useToastStore()
const preferences = usePreferencesStore()
const today = computed(() => todayIn(preferences.prefs.timeZone || env.defaultTimeZone))

const editing = shallowRef<Transaction | null>(null)
const kind = ref<TransactionKind>('despesa')
const amount = ref('')
const date = ref('')
const category = ref('')
const description = ref('')
const error = ref<string | null>(null)

const {
  open: isOpen,
  dirty,
  dismiss,
  show,
  offline,
} = useDraftSheet(() => [kind.value, amount.value, date.value, category.value, description.value])

/** Devolve falso se a pessoa preferiu continuar no que já estava aberto. */
async function open(transaction: Transaction | null = null): Promise<boolean> {
  if (!(await dismiss())) return false
  editing.value = transaction
  kind.value = transaction?.kind ?? 'despesa'
  amount.value = transaction ? centsToAmountText(transaction.amountCents) : ''
  date.value = transaction?.date ?? today.value
  category.value = transaction?.category ?? ''
  description.value = transaction?.description ?? ''
  error.value = null
  show()
  return true
}

async function submit(): Promise<void> {
  error.value = null
  const cents = parseAmountToCents(amount.value)
  if (cents === null) {
    error.value = 'Informe o valor, por exemplo 25,90.'
    return
  }
  const input = {
    kind: kind.value,
    amountCents: cents,
    date: date.value || today.value,
    category: category.value,
    description: description.value,
  }
  const ok = editing.value
    ? await store.updateTransaction(editing.value, input)
    : await store.createTransaction(input)
  if (!ok) {
    error.value = store.actionError
    return
  }
  isOpen.value = false
  toast.show({ text: editing.value ? 'Lançamento atualizado.' : 'Lançamento registrado.' })
  emit('saved', input.date)
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    :title="editing ? 'Editar lançamento' : 'Novo lançamento'"
    :submit-label="editing ? 'Salvar alterações' : 'Registrar lançamento'"
    :dirty="dirty"
    :busy="store.isBusy"
    :disabled="!store.ready"
    :offline="offline"
    :error="error"
    @dismiss="dismiss"
    @submit="submit"
  >
    <div class="grid grid-cols-2 gap-3">
      <div class="space-y-1">
        <label for="financas-valor" class="text-sm font-medium"
          >Valor ({{ preferences.prefs.currency }})</label
        >
        <input
          id="financas-valor"
          v-model="amount"
          type="text"
          inputmode="decimal"
          autocomplete="off"
          placeholder="0,00"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="financas-tipo" class="text-sm font-medium">Tipo</label>
        <select id="financas-tipo" v-model="kind" :class="fieldClass">
          <option v-for="option in TRANSACTION_KINDS" :key="option" :value="option">
            {{ KIND_LABEL[option] }}
          </option>
        </select>
      </div>
    </div>
    <div class="space-y-1">
      <label for="financas-descricao" class="text-sm font-medium">Descrição</label>
      <input
        id="financas-descricao"
        v-model="description"
        type="text"
        maxlength="200"
        :class="fieldClass"
      />
    </div>
    <div class="grid gap-3 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="financas-categoria" class="text-sm font-medium">Categoria</label>
        <input
          id="financas-categoria"
          v-model="category"
          type="text"
          maxlength="40"
          :list="categoryListId"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="financas-data" class="text-sm font-medium">Data</label>
        <input id="financas-data" v-model="date" type="date" :class="fieldClass" />
      </div>
    </div>
  </FormSheet>
</template>
