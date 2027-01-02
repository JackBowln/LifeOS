<script setup lang="ts">
import { computed } from 'vue'
import {
  BOARD_COLORS,
  BOARD_NAME_MAX,
  BOARD_WIP_MAX,
  DEFAULT_PREFERENCES,
  type BoardColor,
  type BoardColumn,
  type TaskStatus,
} from '@lifeos/contracts'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import {
  BOARD_COLOR_LABEL,
  canHideColumn,
  columnTitle,
  moveColumn,
  setColumn,
} from '@/core/work/board-columns'
import { STATUS_LABEL } from '@/core/work/work.logic'
import Button from '@/shared/ui/Button.vue'
import CommitInput from '@/shared/ui/CommitInput.vue'
import { sectionClass } from '@/shared/ui/section.variants'
import { fieldClass } from '@/shared/ui/field.variants'

// Cada alteração é gravada na hora, pela conta. Todos os controles são usáveis só com teclado.
const preferences = usePreferencesStore()
const columns = computed(() => preferences.prefs.boardColumns)

function commit(next: BoardColumn[]): void {
  preferences.update({ boardColumns: next })
}

function patch(status: TaskStatus, change: Partial<Omit<BoardColumn, 'status'>>): void {
  commit(setColumn(columns.value, status, change))
}

function rename(status: TaskStatus, raw: string): void {
  const name = raw.trim().slice(0, BOARD_NAME_MAX)
  patch(status, { name: name === '' ? undefined : name })
}

function changeWip(status: TaskStatus, raw: string): void {
  if (raw.trim() === '') return patch(status, { wipLimit: null })
  const value = Number(raw)
  if (!Number.isFinite(value)) return
  patch(status, { wipLimit: Math.min(BOARD_WIP_MAX, Math.max(1, Math.round(value))) })
}

function restoreDefault(): void {
  commit(DEFAULT_PREFERENCES.boardColumns.map((column) => ({ ...column })))
}
</script>

<template>
  <section aria-labelledby="colunas-titulo" :class="sectionClass" class="space-y-3">
    <h2 id="colunas-titulo" class="text-lg font-semibold tracking-tight">Colunas do quadro</h2>
    <p class="text-sm text-muted-foreground">
      Nome, cor, ordem, visibilidade e limite de trabalho em andamento. Listas, prazos e a escolha
      de estado de cada tarefa continuam com os nomes padrão.
    </p>

    <ol class="divide-y divide-border">
      <li
        v-for="(column, index) in columns"
        :key="column.status"
        class="grid gap-3 py-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto] md:items-end"
      >
        <div class="min-w-0 space-y-1">
          <label :for="`coluna-nome-${column.status}`" class="text-sm font-medium">
            Nome de "{{ STATUS_LABEL[column.status] }}"
          </label>
          <CommitInput
            :id="`coluna-nome-${column.status}`"
            type="text"
            :value="column.name ?? ''"
            :placeholder="STATUS_LABEL[column.status]"
            :maxlength="BOARD_NAME_MAX"
            :class="fieldClass"
            :commit="(text) => rename(column.status, text)"
          />
        </div>

        <div class="space-y-1">
          <label :for="`coluna-cor-${column.status}`" class="text-sm font-medium">Cor</label>
          <select
            :id="`coluna-cor-${column.status}`"
            :value="column.color"
            :class="fieldClass"
            @change="
              patch(column.status, {
                color: ($event.target as HTMLSelectElement).value as BoardColor,
              })
            "
          >
            <option v-for="color in BOARD_COLORS" :key="color" :value="color">
              {{ BOARD_COLOR_LABEL[color] }}
            </option>
          </select>
        </div>

        <div class="space-y-1">
          <label :for="`coluna-wip-${column.status}`" class="text-sm font-medium">
            Limite em andamento
          </label>
          <CommitInput
            :id="`coluna-wip-${column.status}`"
            type="number"
            inputmode="numeric"
            min="1"
            :max="BOARD_WIP_MAX"
            :value="column.wipLimit ?? ''"
            placeholder="Sem limite"
            :class="fieldClass"
            :commit="(text) => changeWip(column.status, text)"
          />
        </div>

        <div class="flex flex-wrap items-center gap-2 md:justify-end">
          <label class="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              class="size-4 accent-primary"
              :checked="!column.hidden"
              :disabled="!column.hidden && !canHideColumn(columns)"
              @change="
                patch(column.status, { hidden: !($event.target as HTMLInputElement).checked })
              "
            />
            Mostrar no quadro
          </label>
          <Button
            variant="outline"
            size="sm"
            :disabled="index === 0"
            :aria-label="`Subir coluna ${columnTitle(column)}`"
            @click="commit(moveColumn(columns, column.status, -1))"
          >
            Subir
          </Button>
          <Button
            variant="outline"
            size="sm"
            :disabled="index === columns.length - 1"
            :aria-label="`Descer coluna ${columnTitle(column)}`"
            @click="commit(moveColumn(columns, column.status, 1))"
          >
            Descer
          </Button>
        </div>
      </li>
    </ol>

    <Button variant="ghost" size="sm" @click="restoreDefault">Restaurar padrão</Button>
  </section>
</template>
