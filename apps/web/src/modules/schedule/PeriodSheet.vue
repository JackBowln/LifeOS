<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue'
import {
  SCHEDULE_KINDS,
  SCHEDULE_NAME_MAX,
  SCHEDULE_NOTE_MAX,
  type ScheduleEntry,
  type ScheduleKind,
} from '@lifeos/contracts'
import { KIND_LABEL } from '@/core/schedule/schedule.logic'
import { useScheduleStore } from '@/core/schedule/schedule.store'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** Registra ou edita uma folga ou dia de trabalho de quem está na conta (LIFE-103). */
const props = defineProps<{ personName: string }>()
const spaces = useSpacesStore()
const store = useScheduleStore()
const toast = useToastStore()

const editing = shallowRef<ScheduleEntry | null>(null)
const kind = ref<ScheduleKind>('folga')
const name = ref('')
const startDate = ref('')
const endDate = ref('')
const note = ref('')
const error = ref<string | null>(null)

const {
  open: isOpen,
  dirty,
  dismiss,
  show,
  offline,
} = useDraftSheet(() => [kind.value, name.value, startDate.value, endDate.value, note.value])
// O rascunho é do espaço em que foi aberto: trocar de espaço não pode gravá-lo no novo.
watch(
  () => spaces.activeSpace?.id,
  () => (isOpen.value = false),
)

function open(entry: ScheduleEntry | null = null): void {
  if (isOpen.value) return
  editing.value = entry
  kind.value = entry?.kind ?? 'folga'
  name.value = props.personName
  startDate.value = entry?.startDate ?? ''
  endDate.value = entry?.endDate ?? ''
  note.value = entry?.note ?? ''
  error.value = null
  show()
}

async function submit(): Promise<void> {
  error.value = null
  if (!startDate.value) {
    error.value = 'Informe a data inicial.'
    return
  }
  const ok = await store.save(editing.value, {
    kind: kind.value,
    startDate: startDate.value,
    endDate: endDate.value || startDate.value,
    personName: name.value,
    note: note.value,
  })
  if (!ok) {
    error.value = store.actionError
    return
  }
  isOpen.value = false
  toast.show({ text: editing.value ? 'Período salvo.' : 'Período registrado.' })
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    :title="editing ? 'Editar período' : 'Registrar período'"
    :submit-label="editing ? 'Salvar período' : 'Registrar'"
    :dirty="dirty"
    :busy="store.isBusy"
    :disabled="!store.loaded"
    :offline="offline"
    :error="error"
    @dismiss="dismiss"
    @submit="submit"
  >
    <div class="grid gap-3 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="folgas-tipo" class="text-sm font-medium">Tipo</label>
        <select id="folgas-tipo" v-model="kind" :class="fieldClass">
          <option v-for="option in SCHEDULE_KINDS" :key="option" :value="option">
            {{ KIND_LABEL[option] }}
          </option>
        </select>
      </div>
      <div class="space-y-1">
        <label for="folgas-nome" class="text-sm font-medium">Seu nome neste espaço</label>
        <input
          id="folgas-nome"
          v-model="name"
          type="text"
          :maxlength="SCHEDULE_NAME_MAX"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="folgas-inicio" class="text-sm font-medium">Primeiro dia</label>
        <input id="folgas-inicio" v-model="startDate" type="date" :class="fieldClass" />
      </div>
      <div class="space-y-1">
        <label for="folgas-fim" class="text-sm font-medium">Último dia</label>
        <input
          id="folgas-fim"
          v-model="endDate"
          type="date"
          :min="startDate"
          aria-describedby="folgas-fim-ajuda"
          :class="fieldClass"
        />
        <p id="folgas-fim-ajuda" class="text-xs text-muted-foreground">Vazio: só o primeiro dia.</p>
      </div>
      <div class="space-y-1 sm:col-span-2">
        <label for="folgas-nota" class="text-sm font-medium">Nota (opcional)</label>
        <input
          id="folgas-nota"
          v-model="note"
          type="text"
          :maxlength="SCHEDULE_NOTE_MAX"
          placeholder="Ex.: férias, turno da noite"
          :class="fieldClass"
        />
      </div>
    </div>
    <p class="text-xs text-muted-foreground wrap-anywhere">
      Todas as pessoas do espaço “{{ spaces.activeSpace?.name }}” veem o que você registrar aqui. Só
      você pode editar ou apagar.
    </p>
  </FormSheet>
</template>
