<script setup lang="ts">
import type { Item } from '@lifeos/contracts'
import Button from '@/shared/ui/Button.vue'

/** Editar, lixeira e restaurar. Mesmos rótulos em tabela, lista e galeria. */
defineProps<{ item: Item; showTrash: boolean; disabled: boolean }>()
const emit = defineEmits<{ edit: []; trash: []; restore: [] }>()
</script>

<template>
  <span class="inline-flex flex-wrap gap-1">
    <template v-if="!showTrash">
      <Button
        variant="outline"
        size="sm"
        :aria-label="`Editar ${item.title}`"
        :disabled="disabled"
        @click="emit('edit')"
        >Editar</Button
      >
      <Button
        variant="ghost"
        size="sm"
        :aria-label="`Enviar para a lixeira: ${item.title}`"
        :disabled="disabled"
        @click="emit('trash')"
        >Lixeira</Button
      >
    </template>
    <Button
      v-else
      variant="outline"
      size="sm"
      :aria-label="`Restaurar ${item.title}`"
      :disabled="disabled"
      @click="emit('restore')"
      >Restaurar</Button
    >
  </span>
</template>
