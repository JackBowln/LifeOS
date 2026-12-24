<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import {
  ConnectionMode,
  Handle,
  Position,
  VueFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeDragEvent,
} from '@vue-flow/core'
import '@vue-flow/core/dist/style.css'
import { toPosition, type MapContent } from '@/core/mindmaps/mindmap.logic'
import Button from '@/shared/ui/Button.vue'

/**
 * Desenho do mapa. Arrastar move e puxar de uma borda à outra liga; as mesmas ações existem fora
 * dele, no painel da ideia e na lista. A roda do mouse continua rolando a página.
 */
const props = defineProps<{ map: MapContent; selectedId: string | null; editable: boolean }>()
const emit = defineEmits<{
  select: [id: string]
  move: [id: string, position: { x: number; y: number }]
  connect: [from: string, to: string]
}>()

const flow = useTemplateRef<InstanceType<typeof VueFlow>>('flow')

const nodes = computed<Node[]>(() =>
  props.map.nodes.map((node) => ({
    id: node.id,
    type: 'ideia',
    position: { x: node.x, y: node.y },
    data: node.text,
    // O padrão da biblioteca descreve o elemento em inglês; o botão de dentro já diz o que é.
    domAttributes: { 'aria-roledescription': undefined },
  })),
)
const edges = computed<Edge[]>(() =>
  props.map.edges.map(({ from, to }) => ({ id: `${from}>${to}`, source: from, target: to })),
)

function onDragStop({ node }: NodeDragEvent): void {
  const position = { x: toPosition(node.position.x), y: toPosition(node.position.y) }
  const before = props.map.nodes.find((item) => item.id === node.id)
  if (before && (before.x !== position.x || before.y !== position.y))
    emit('move', node.id, position)
}
const onConnect = ({ source, target }: Connection) => emit('connect', source, target)
</script>

<template>
  <div class="space-y-2">
    <div class="flex flex-wrap gap-2" role="group" aria-label="Zoom do mapa">
      <Button variant="outline" size="sm" @click="flow?.zoomIn()">Aproximar</Button>
      <Button variant="outline" size="sm" @click="flow?.zoomOut()">Afastar</Button>
      <Button variant="outline" size="sm" @click="flow?.fitView({ maxZoom: 1 })">Ver tudo</Button>
    </div>
    <div
      role="group"
      aria-label="Desenho do mapa"
      class="h-[60vh] min-h-80 overflow-hidden rounded-md border border-border bg-background"
    >
      <VueFlow
        ref="flow"
        :nodes="nodes"
        :edges="edges"
        :connection-mode="ConnectionMode.Loose"
        :nodes-draggable="editable"
        :nodes-connectable="editable"
        :nodes-focusable="false"
        :edges-focusable="false"
        :elements-selectable="false"
        disable-keyboard-a11y
        :delete-key-code="null"
        :zoom-on-scroll="false"
        :prevent-scrolling="false"
        :zoom-on-double-click="false"
        :min-zoom="0.2"
        fit-view-on-init
        @node-drag-stop="onDragStop"
        @connect="onConnect"
      >
        <template #node-ideia="{ id, data }">
          <Handle type="target" :position="Position.Left" />
          <button
            type="button"
            class="block max-w-52 cursor-pointer rounded-md border bg-card px-3 py-2 text-left text-sm wrap-anywhere text-foreground"
            :class="id === selectedId ? 'border-primary ring-2 ring-primary' : 'border-input'"
            :aria-pressed="id === selectedId"
            @click="emit('select', id)"
          >
            {{ data }}
          </button>
          <Handle type="source" :position="Position.Right" />
        </template>
      </VueFlow>
    </div>
  </div>
</template>

<style scoped>
:deep(.vue-flow__edge-path),
:deep(.vue-flow__connection-path) {
  stroke: var(--color-muted-foreground);
  stroke-width: 2;
  fill: none;
}
:deep(.vue-flow__handle) {
  width: 12px;
  height: 12px;
  border: 2px solid var(--color-background);
  border-radius: 50%;
  background: var(--color-primary);
}
/* Área de toque maior que o ponto desenhado. */
:deep(.vue-flow__handle)::after {
  content: '';
  position: absolute;
  inset: -10px;
}
:deep(.vue-flow__handle:not(.connectable)) {
  visibility: hidden;
}
</style>
