<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { DESCRIPTION_MAX, type Task } from '@lifeos/contracts'
import Button from '@/shared/ui/Button.vue'
import { areaClass } from '@/shared/ui/field.variants'

const props = defineProps<{ task: Task; canEdit: boolean; busy: boolean }>()
const emit = defineEmits<{ save: [description: string] }>()
/** Há texto ainda não salvo. */
const dirty = defineModel<boolean>('dirty')

const id = useId()
const text = ref(props.task.description)
const changed = computed(() => text.value !== props.task.description)
watch(changed, (value) => (dirty.value = value))
/** O texto mudou em outro lugar enquanto a pessoa escrevia. */
const conflict = ref(false)
watch(changed, (value) => {
  if (!value) conflict.value = false
})

/** O último texto enviado: ele voltando do servidor não é mudança de outra pessoa. */
let sent: string | null = null
function save(): void {
  sent = text.value
  emit('save', text.value)
}

// Mudança vinda de fora entra no campo, exceto se houver texto ainda não salvo.
watch(
  () => props.task.description,
  (next, previous) => {
    const own = sent !== null && next.trim() === sent.trim()
    if (text.value === previous || (own && text.value === sent)) text.value = next
    else if (own) conflict.value = false
    else if (text.value !== next) conflict.value = true
  },
)
</script>

<template>
  <form class="space-y-2 text-sm" novalidate @submit.prevent="save">
    <label class="font-medium" :for="id">Descrição</label>
    <textarea
      :id="id"
      v-model="text"
      rows="4"
      :maxlength="DESCRIPTION_MAX"
      :readonly="!canEdit"
      :aria-describedby="`${id}-contagem`"
      :class="areaClass"
    />
    <p :id="`${id}-contagem`" class="text-xs text-muted-foreground">
      {{ text.length }} de {{ DESCRIPTION_MAX }} caracteres
    </p>
    <div v-if="conflict" role="alert" class="space-y-1 text-xs">
      <p class="font-medium text-warning">
        A descrição mudou em outro lugar. Salvar troca o texto abaixo pelo seu.
      </p>
      <p class="max-h-32 overflow-y-auto whitespace-pre-wrap break-words text-muted-foreground">
        {{ task.description || 'A descrição foi apagada.' }}
      </p>
    </div>
    <Button v-if="canEdit && changed" type="submit" variant="outline" size="sm" :busy="busy">
      Salvar descrição
    </Button>
  </form>
</template>
