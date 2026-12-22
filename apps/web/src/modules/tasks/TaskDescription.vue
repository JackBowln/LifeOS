<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { DESCRIPTION_MAX, type Task } from '@lifeos/contracts'
import Button from '@/shared/ui/Button.vue'
import { areaClass } from '@/shared/ui/field.variants'

const props = defineProps<{ task: Task; canEdit: boolean; busy: boolean }>()
const emit = defineEmits<{ save: [description: string] }>()

const id = useId()
const text = ref(props.task.description)
const changed = computed(() => text.value !== props.task.description)

// Mudança vinda de fora entra no campo, exceto se houver texto ainda não salvo.
watch(
  () => props.task.description,
  (next, previous) => {
    if (text.value === previous) text.value = next
  },
)
</script>

<template>
  <div class="min-w-0 space-y-1 text-xs">
    <p
      v-if="task.description"
      class="min-w-0 basis-full truncate text-muted-foreground"
      data-testid="descricao-linha"
    >
      {{ task.description }}
    </p>
    <details class="open:basis-full">
      <summary class="cursor-pointer py-1 text-muted-foreground">Descrição</summary>
      <form class="mt-2 space-y-2" novalidate @submit.prevent="emit('save', text)">
        <label class="sr-only" :for="id">Descrição de "{{ task.title }}"</label>
        <textarea
          :id="id"
          v-model="text"
          rows="4"
          :maxlength="DESCRIPTION_MAX"
          :readonly="!canEdit || busy"
          :aria-describedby="`${id}-contagem`"
          :class="areaClass"
        />
        <p :id="`${id}-contagem`" class="text-muted-foreground">
          {{ text.length }} de {{ DESCRIPTION_MAX }} caracteres
        </p>
        <Button
          v-if="canEdit"
          type="submit"
          variant="outline"
          size="sm"
          :busy="busy"
          :disabled="!changed"
        >
          Salvar descrição
        </Button>
      </form>
    </details>
  </div>
</template>
