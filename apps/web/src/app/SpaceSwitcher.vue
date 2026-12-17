<script setup lang="ts">
import { computed } from 'vue'
import { useSpacesStore } from '@/core/spaces/spaces.store'

const spaces = useSpacesStore()
const activeId = computed(() => spaces.activeSpace?.id ?? '')
</script>

<template>
  <div v-if="spaces.spaces.length > 0" class="space-y-1 px-2">
    <label for="espaco-ativo" class="block px-2 text-xs font-medium text-muted-foreground"
      >Espaço ativo</label
    >
    <select
      id="espaco-ativo"
      :value="activeId"
      class="h-9 w-full rounded-md border border-input bg-card px-2 text-sm text-foreground focus-visible:outline-none"
      @change="spaces.setActive(($event.target as HTMLSelectElement).value)"
    >
      <option v-for="space in spaces.spaces" :key="space.id" :value="space.id">
        {{ space.name }}{{ space.type === 'personal' ? ' (pessoal)' : '' }}
      </option>
    </select>
  </div>
</template>
