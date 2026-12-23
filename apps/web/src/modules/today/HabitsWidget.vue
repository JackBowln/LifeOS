<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Check, Undo2 } from 'lucide-vue-next'
import type { Habit } from '@lifeos/contracts'
import { useHabitsStore } from '@/core/habits/habits.store'
import { groupByRoutine, habitsFor, isDone, progressText } from '@/core/habits/habits.logic'
import Button from '@/shared/ui/Button.vue'
import Skeleton from '@/shared/ui/Skeleton.vue'
import { compactFieldClass } from '@/shared/ui/field.variants'

/** Hábitos de hoje com check-in. Pausar, criar e ver o histórico ficam no módulo Hábitos. */
const props = defineProps<{ today: string }>()
const habits = useHabitsStore()
const list = computed(() => habitsFor(habits.habits, props.today))
const groups = computed(() => groupByRoutine(list.value))
const amounts = reactive<Record<string, string | number>>({})
const feedback = ref('')
const formError = ref<string | null>(null)

function checkinOf(habit: Habit) {
  return habits.checkinsOf(habit.id).get(props.today)
}

const doneCount = computed(() => list.value.filter((item) => isDone(item, checkinOf(item))).length)

async function record(habit: Habit): Promise<void> {
  feedback.value = ''
  formError.value = null
  habits.clearActionError()
  // O campo numérico entrega número, ou texto vazio.
  const raw = String(amounts[habit.id] ?? '').trim()
  if (habit.kind !== 'binary' && raw === '') {
    formError.value = `Informe um valor para ${habit.name}.`
    return
  }
  const value = habit.kind === 'binary' ? 1 : Number(raw)
  if (await habits.recordCheckin(habit, { date: props.today, status: 'feito', value })) {
    feedback.value = `${habit.name}: registrado.`
    if (String(amounts[habit.id] ?? '').trim() === raw) amounts[habit.id] = ''
  }
}

async function undo(habit: Habit): Promise<void> {
  feedback.value = ''
  formError.value = null
  habits.clearActionError()
  if (await habits.removeCheckin(habit, props.today)) {
    feedback.value = `${habit.name}: registro de hoje removido.`
  }
}
</script>

<template>
  <p v-if="habits.error" role="alert" class="text-sm text-destructive">{{ habits.error }}</p>
  <Skeleton v-else-if="!habits.loaded" label="Carregando hábitos…" :count="2" block-class="h-8" />
  <p v-else-if="list.length === 0" class="text-sm text-muted-foreground">
    Nenhum hábito programado para hoje.
  </p>
  <template v-else>
    <p class="text-sm text-muted-foreground">{{ doneCount }} de {{ list.length }} feitos</p>
    <section v-for="group in groups" :key="group.title" :aria-label="group.title">
      <h3 v-if="groups.some((item) => item.routine)" class="pt-2 text-sm font-semibold">
        {{ group.title }}
      </h3>
      <ul class="divide-y divide-border text-sm">
        <li
          v-for="habit in group.habits"
          :key="habit.id"
          class="flex flex-wrap items-center justify-between gap-2 py-2"
        >
          <div class="min-w-0">
            <p class="break-words font-medium">{{ habit.name }}</p>
            <p class="text-xs text-muted-foreground">{{ progressText(habit, checkinOf(habit)) }}</p>
          </div>
          <div class="flex items-center gap-2">
            <template v-if="habit.kind !== 'binary' && checkinOf(habit)?.status !== 'pausa'">
              <input
                v-model="amounts[habit.id]"
                type="number"
                min="0"
                step="any"
                :aria-label="`Valor de hoje para ${habit.name}${habit.unit ? ` (${habit.unit})` : ''}`"
                :class="compactFieldClass"
                class="w-20"
                @keydown.enter="record(habit)"
              />
              <Button
                variant="outline"
                size="sm"
                :aria-label="`Registrar valor de hoje para ${habit.name}`"
                :busy="habits.isBusy"
                @click="record(habit)"
              >
                Registrar
              </Button>
            </template>
            <Button
              v-if="checkinOf(habit)"
              variant="outline"
              size="sm"
              :aria-label="`Desfazer registro de hoje de ${habit.name}`"
              :busy="habits.isBusy"
              @click="undo(habit)"
            >
              <Undo2 class="size-4" aria-hidden="true" />
              Desfazer
            </Button>
            <Button
              v-else-if="habit.kind === 'binary'"
              variant="outline"
              size="sm"
              :aria-label="`Marcar ${habit.name} como feito hoje`"
              :busy="habits.isBusy"
              @click="record(habit)"
            >
              <Check class="size-4" aria-hidden="true" />
              Feito
            </Button>
          </div>
        </li>
      </ul>
    </section>
  </template>
  <p v-if="formError || habits.actionError" role="alert" class="text-sm text-destructive">
    {{ formError || habits.actionError }}
  </p>
  <p role="status" class="sr-only">{{ feedback }}</p>
</template>
