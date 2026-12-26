<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import {
  HABIT_KINDS,
  HABIT_ROUTINES,
  type Habit,
  type HabitKind,
  type HabitRoutine,
} from '@lifeos/contracts'
import { KIND_LABEL, ROUTINE_LABEL, WEEKDAY_SHORT } from '@/core/habits/habits.logic'
import { useHabitsStore } from '@/core/habits/habits.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** Cria ou edita um hábito (LIFE-103). O registro do dia fica na página. */
const habits = useHabitsStore()
const toast = useToastStore()

const editing = shallowRef<Habit | null>(null)
const name = ref('')
const kind = ref<HabitKind>('binary')
const unit = ref('')
const target = ref('1')
const weekdays = ref<number[]>([])
const routine = ref<HabitRoutine | ''>('')
const reminderTime = ref('')
const error = ref<string | null>(null)

function draft() {
  const numeric = kind.value !== 'binary'
  return {
    name: name.value,
    kind: kind.value,
    unit: numeric ? unit.value : '',
    target: numeric ? Number(target.value) : 1,
    weekdays: weekdays.value,
    routine: routine.value || null,
    reminderTime: reminderTime.value || null,
  }
}
const { open: isOpen, dirty, dismiss, show, offline } = useDraftSheet(draft)

function open(habit: Habit | null = null): void {
  if (isOpen.value) return
  editing.value = habit
  name.value = habit?.name ?? ''
  kind.value = habit?.kind ?? 'binary'
  unit.value = habit?.unit ?? ''
  target.value = String(habit?.target ?? 1)
  weekdays.value = [...(habit?.weekdays ?? [1, 2, 3, 4, 5])]
  routine.value = habit?.routine ?? ''
  reminderTime.value = habit?.reminderTime ?? ''
  error.value = null
  show()
}

async function submit(): Promise<void> {
  error.value = null
  // O registro pode ter mudado em outro aparelho: vale a versão mais recente.
  const current = habits.habits.find((habit) => habit.id === editing.value?.id) ?? editing.value
  const ok = current
    ? await habits.updateHabit(current, draft())
    : await habits.createHabit(draft())
  if (!ok) {
    // O erro é desta folha: na página, ficaria repetido atrás dela.
    error.value = habits.actionError
    habits.clearActionError()
    return
  }
  isOpen.value = false
  toast.show({ text: editing.value ? 'Hábito salvo.' : 'Hábito criado.' })
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    :title="editing ? 'Editar hábito' : 'Novo hábito'"
    :submit-label="editing ? 'Salvar hábito' : 'Criar hábito'"
    :dirty="dirty"
    :busy="habits.isBusy"
    :disabled="!habits.ready"
    :offline="offline"
    :error="error"
    @dismiss="dismiss"
    @submit="submit"
  >
    <div class="space-y-1">
      <label for="habito-nome" class="text-sm font-medium">Nome</label>
      <input
        id="habito-nome"
        v-model="name"
        type="text"
        :class="fieldClass"
        maxlength="120"
        placeholder="Ex.: Ler, Meditar, Caminhar"
      />
    </div>

    <div class="space-y-1">
      <label for="habito-tipo" class="text-sm font-medium">Tipo</label>
      <select id="habito-tipo" v-model="kind" :class="fieldClass">
        <option v-for="option in HABIT_KINDS" :key="option" :value="option">
          {{ KIND_LABEL[option] }}
        </option>
      </select>
    </div>

    <div v-if="kind !== 'binary'" class="grid gap-3 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="habito-meta" class="text-sm font-medium">Meta</label>
        <input
          id="habito-meta"
          v-model="target"
          type="number"
          min="0"
          step="any"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="habito-unidade" class="text-sm font-medium">Unidade</label>
        <input
          id="habito-unidade"
          v-model="unit"
          type="text"
          maxlength="20"
          :class="fieldClass"
          placeholder="Ex.: páginas, min"
        />
      </div>
    </div>

    <fieldset class="space-y-2">
      <legend class="text-sm font-medium">Dias da semana</legend>
      <div class="flex flex-wrap gap-3">
        <label
          v-for="(label, day) in WEEKDAY_SHORT"
          :key="day"
          class="flex items-center gap-1 text-sm"
        >
          <input v-model="weekdays" type="checkbox" :value="day" />
          {{ label }}
        </label>
      </div>
      <p class="text-xs text-muted-foreground">
        Dias não marcados são folga: não contam nem quebram a sequência.
      </p>
    </fieldset>

    <div class="grid gap-3 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="habito-rotina" class="text-sm font-medium">Rotina</label>
        <select id="habito-rotina" v-model="routine" :class="fieldClass">
          <option value="">Nenhuma</option>
          <option v-for="option in HABIT_ROUTINES" :key="option" :value="option">
            {{ ROUTINE_LABEL[option] }}
          </option>
        </select>
      </div>
      <div class="space-y-1">
        <label for="habito-lembrete" class="text-sm font-medium">Lembrete (opcional)</label>
        <input
          id="habito-lembrete"
          v-model="reminderTime"
          type="time"
          :class="fieldClass"
          aria-describedby="habito-lembrete-ajuda"
        />
      </div>
      <p id="habito-lembrete-ajuda" class="text-xs text-muted-foreground sm:col-span-2">
        O lembrete aparece dentro do LifeOS, com o app aberto. Deixe o horário vazio para não ser
        lembrado deste hábito.
      </p>
    </div>
  </FormSheet>
</template>
