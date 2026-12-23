<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useHabitReminders } from '@/core/habits/useHabitReminders'
import Button from '@/shared/ui/Button.vue'

/** Lembretes de hábitos em qualquer tela, com o app aberto (ADR-120). Não há envio ao celular. */
const { due, today } = useHabitReminders()

/** Dispensados neste aparelho. A chave leva o dia, então o lembrete volta amanhã. */
const STORAGE_KEY = 'lifeos.habit-reminders.dismissed'
const dismissed = ref<string[]>(read())

function read(): string[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((key) => typeof key === 'string') : []
  } catch {
    return []
  }
}

const keyOf = (id: string, time: string | null) => `${today.value}:${id}:${time}`
const visible = computed(() =>
  due.value.filter((habit) => !dismissed.value.includes(keyOf(habit.id, habit.reminderTime))),
)

function dismiss(): void {
  dismissed.value = [
    ...dismissed.value.filter((key) => key.startsWith(today.value)),
    ...visible.value.map((habit) => keyOf(habit.id, habit.reminderTime)),
  ]
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(dismissed.value))
  } catch {
    // Sem armazenamento, fica dispensado só até recarregar.
  }
}
</script>

<template>
  <aside
    v-if="visible.length"
    aria-label="Lembretes de hábitos"
    class="border-b border-border bg-accent text-sm text-accent-foreground"
  >
    <div
      class="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 md:px-8"
    >
      <p role="status" class="min-w-0 wrap-anywhere">
        <strong class="font-semibold">Hora de:</strong>
        {{ visible.map((habit) => `${habit.name} (${habit.reminderTime})`).join(', ') }}
      </p>
      <div class="flex items-center gap-3">
        <RouterLink to="/habitos" class="font-medium underline underline-offset-2"
          >Abrir hábitos</RouterLink
        >
        <Button variant="outline" size="sm" @click="dismiss">Dispensar por hoje</Button>
      </div>
    </div>
  </aside>
</template>
