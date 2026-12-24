<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { MIND_MAP_TEXT_MAX, type MindMapNode } from '@lifeos/contracts'
import { neighboursOf, type MapContent } from '@/core/mindmaps/mindmap.logic'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'

/** Tudo o que dá para fazer com uma ideia, sem precisar arrastar nada. Serve ao mapa e à lista. */
const props = defineProps<{ map: MapContent; node: MindMapNode }>()
const emit = defineEmits<{
  rename: [text: string]
  add: [text: string]
  connect: [id: string]
  disconnect: [id: string]
  remove: []
}>()
const uid = useId()

const text = ref('')
const child = ref('')
const target = ref('')
watch(
  () => [props.node.id, props.node.text],
  () => (text.value = props.node.text),
  { immediate: true },
)
watch(
  () => props.node.id,
  () => {
    child.value = ''
    target.value = ''
  },
)

const linked = computed(() => neighboursOf(props.map, props.node.id))
const others = computed(() =>
  props.map.nodes.filter((node) => node.id !== props.node.id && !linked.value.includes(node)),
)

function rename(): void {
  const value = text.value.trim()
  // Texto vazio não vale: volta ao que estava. Para tirar a ideia, há o botão de excluir.
  if (value) emit('rename', value)
  text.value = value || props.node.text
}

function add(): void {
  const value = child.value.trim()
  if (!value) return
  emit('add', value)
  child.value = ''
}

function connect(): void {
  if (!target.value) return
  emit('connect', target.value)
  target.value = ''
}
</script>

<template>
  <div role="group" :aria-label="`Editar ideia: ${node.text}`" class="space-y-4">
    <div class="grid gap-4 sm:grid-cols-2">
      <form class="space-y-1 sm:col-span-2" @submit.prevent="rename">
        <label :for="`${uid}-texto`" class="text-sm font-medium">Texto da ideia</label>
        <input
          :id="`${uid}-texto`"
          v-model="text"
          type="text"
          :maxlength="MIND_MAP_TEXT_MAX"
          :class="fieldClass"
          @change="rename"
        />
      </form>
      <form class="min-w-0 space-y-1" @submit.prevent="add">
        <label :for="`${uid}-nova`" class="text-sm font-medium">Nova ideia ligada a esta</label>
        <div class="flex flex-wrap gap-2">
          <input
            :id="`${uid}-nova`"
            v-model="child"
            type="text"
            :maxlength="MIND_MAP_TEXT_MAX"
            :class="fieldClass"
            class="min-w-0"
          />
          <Button type="submit" variant="outline">Adicionar</Button>
        </div>
      </form>
      <form v-if="others.length" class="min-w-0 space-y-1" @submit.prevent="connect">
        <label :for="`${uid}-ligar`" class="text-sm font-medium">Ligar a outra ideia</label>
        <div class="flex flex-wrap gap-2">
          <select :id="`${uid}-ligar`" v-model="target" :class="fieldClass" class="min-w-0">
            <option value="" disabled>Escolha a ideia</option>
            <option v-for="option in others" :key="option.id" :value="option.id">
              {{ option.text }}
            </option>
          </select>
          <Button type="submit" variant="outline">Ligar</Button>
        </div>
      </form>
    </div>
    <div v-if="linked.length" class="space-y-1">
      <p :id="`${uid}-ligacoes`" class="text-sm font-medium">Ligada a</p>
      <ul :aria-labelledby="`${uid}-ligacoes`" class="flex flex-wrap gap-2 text-sm">
        <li
          v-for="item in linked"
          :key="item.id"
          class="flex max-w-full items-center gap-1 rounded-md border border-border pl-3"
        >
          <span class="min-w-0 wrap-anywhere">{{ item.text }}</span>
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`Desligar de ${item.text}`"
            @click="emit('disconnect', item.id)"
          >
            Desligar
          </Button>
        </li>
      </ul>
    </div>
    <Button
      variant="ghost"
      size="sm"
      :aria-label="`Excluir ideia: ${node.text}`"
      @click="emit('remove')"
    >
      Excluir ideia
    </Button>
  </div>
</template>
