<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { MIND_MAP_TEXT_MAX, MIND_MAP_TITLE_MAX, type MindMap } from '@lifeos/contracts'
import {
  addNode,
  changeNode,
  connect,
  disconnect,
  neighboursOf,
  removeNode,
  type MapContent,
} from '@/core/mindmaps/mindmap.logic'
import RecordLinks from '@/core/links/RecordLinks.vue'
import { useMapEditor } from '@/core/mindmaps/useMapEditor'
import { newRecordId } from '@/core/work/work.repo'
import { useConfirmStore } from '@/core/ui/confirm.store'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
  subsectionClass,
} from '@/shared/ui/section.variants'
import MapCanvas from './MapCanvas.vue'
import NodeEditor from './NodeEditor.vue'

/** Editor de um mapa, em desenho ou em lista. As duas formas fazem as mesmas coisas. */
const props = defineProps<{ map: MindMap; canWrite: boolean }>()
defineEmits<{ close: [] }>()

const confirm = useConfirmStore()
const editor = useMapEditor(() => props.map)
const { content, status, problem, canUndo, canRedo } = editor

const VIEW_LABEL = { map: 'Mapa', list: 'Lista' } as const
type View = keyof typeof VIEW_LABEL
const view = ref<View>('map')
const selectedId = ref<string | null>(null)
const selected = computed(
  () => content.value.nodes.find((node) => node.id === selectedId.value) ?? null,
)

const STATUS_LABEL = {
  saved: 'Tudo salvo.',
  saving: 'Salvando…',
  failed: 'Não salvo.',
  conflict: 'Não salvo.',
}

const newIdea = ref('')
function add(text: string, linkedTo: string | null): boolean {
  return editor.apply(addNode(content.value, { id: newRecordId(), text }, linkedTo))
}
function addLoose(): void {
  const text = newIdea.value.trim()
  if (text && add(text, null)) newIdea.value = ''
}

function rename(event: Event): void {
  const input = event.target as HTMLInputElement
  const title = input.value.trim()
  if (title && title !== content.value.title) editor.apply({ ...content.value, title })
  input.value = content.value.title
}

function linkedText(map: MapContent, id: string): string {
  const names = neighboursOf(map, id).map((node) => node.text)
  return names.length ? `Ligada a: ${names.join(', ')}` : 'Sem ligações'
}

/** Ctrl/Cmd+Z fora de um campo; dentro dele, o navegador desfaz a digitação. */
function onKeydown(event: KeyboardEvent): void {
  if (!props.canWrite || !(event.ctrlKey || event.metaKey) || event.altKey) return
  if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select')) return
  const key = event.key.toLowerCase()
  if (key !== 'z' && key !== 'y') return
  event.preventDefault()
  if (key === 'y' || event.shiftKey) editor.redo()
  else editor.undo()
}

/** Antes de sair, grava o que falta. Se não der, só sai com a confirmação de quem edita. */
async function mayLeave(): Promise<boolean> {
  await editor.flush()
  if (!editor.isDirty()) return true
  return confirm.ask({
    title: 'Sair sem salvar?',
    text: 'As últimas mudanças do mapa não foram gravadas e serão perdidas.',
    action: 'Sair sem salvar',
    destructive: true,
  })
}
onBeforeRouteLeave(mayLeave)
onBeforeRouteUpdate((to) => to.query['mapa'] === props.map.id || mayLeave())

function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (editor.isDirty()) event.preventDefault()
}
onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('beforeunload', onBeforeUnload)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('beforeunload', onBeforeUnload)
  void editor.flush()
})
</script>

<template>
  <section aria-labelledby="mapa-titulo" :class="sectionClass" class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="mapa-titulo" :class="sectionTitleClass" class="min-w-0 wrap-anywhere">
        {{ content.title }}
      </h2>
      <Button variant="ghost" size="sm" @click="$emit('close')">Voltar aos mapas</Button>
    </div>

    <div v-if="canWrite" class="grid gap-3 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="mapa-nome" class="text-sm font-medium">Nome do mapa</label>
        <input
          id="mapa-nome"
          :value="content.title"
          type="text"
          :maxlength="MIND_MAP_TITLE_MAX"
          :class="fieldClass"
          @change="rename"
        />
      </div>
      <form class="min-w-0 space-y-1" @submit.prevent="addLoose">
        <label for="mapa-ideia" class="text-sm font-medium">Nova ideia</label>
        <div class="flex flex-wrap gap-2">
          <input
            id="mapa-ideia"
            v-model="newIdea"
            type="text"
            :maxlength="MIND_MAP_TEXT_MAX"
            :class="fieldClass"
            class="min-w-0"
          />
          <Button type="submit">Adicionar ideia</Button>
        </div>
      </form>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap gap-2" role="group" aria-label="Ver como">
        <Button
          v-for="option in Object.keys(VIEW_LABEL) as View[]"
          :key="option"
          :variant="view === option ? 'default' : 'ghost'"
          size="sm"
          :aria-pressed="view === option"
          @click="view = option"
        >
          {{ VIEW_LABEL[option] }}
        </Button>
      </div>
      <div v-if="canWrite" class="flex flex-wrap items-center gap-2">
        <p role="status" class="text-sm text-muted-foreground">{{ STATUS_LABEL[status] }}</p>
        <Button variant="outline" size="sm" :disabled="!canUndo" @click="editor.undo">
          Desfazer
        </Button>
        <Button variant="outline" size="sm" :disabled="!canRedo" @click="editor.redo">
          Refazer
        </Button>
      </div>
    </div>

    <div v-if="problem" role="alert" class="flex flex-wrap items-center gap-2 text-sm">
      <p class="text-destructive">{{ problem }}</p>
      <Button v-if="status === 'conflict'" variant="outline" size="sm" @click="editor.reload">
        Carregar a versão salva
      </Button>
      <Button v-else-if="status === 'failed'" variant="outline" size="sm" @click="editor.flush">
        Tentar de novo
      </Button>
    </div>

    <p v-if="content.nodes.length === 0" :class="emptyClass">
      {{ canWrite ? 'Mapa vazio. Escreva a primeira ideia acima.' : 'Este mapa está vazio.' }}
    </p>
    <template v-else-if="view === 'map'">
      <MapCanvas
        :map="content"
        :selected-id="selectedId"
        :editable="canWrite"
        @select="selectedId = $event"
        @move="(id, position) => editor.apply(changeNode(content, id, position))"
        @connect="(from, to) => editor.apply(connect(content, from, to))"
      />
      <template v-if="canWrite">
        <NodeEditor
          v-if="selected"
          :map="content"
          :node="selected"
          @rename="editor.apply(changeNode(content, selected.id, { text: $event }))"
          @add="add($event, selected.id)"
          @connect="editor.apply(connect(content, selected.id, $event))"
          @disconnect="editor.apply(disconnect(content, selected.id, $event))"
          @remove="editor.apply(removeNode(content, selected.id))"
        />
        <p v-else class="text-sm text-muted-foreground">
          Escolha uma ideia para editar. Arraste para mover, ou puxe de um ponto a outro para ligar.
        </p>
      </template>
    </template>
    <ul v-else aria-label="Ideias" :class="ruledListClass">
      <li v-for="node in content.nodes" :key="node.id" class="space-y-3 py-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0 wrap-anywhere">
            <p class="font-medium">{{ node.text }}</p>
            <p class="text-sm text-muted-foreground">{{ linkedText(content, node.id) }}</p>
          </div>
          <Button
            v-if="canWrite"
            variant="ghost"
            size="sm"
            :aria-expanded="selectedId === node.id"
            :aria-label="`Editar: ${node.text}`"
            @click="selectedId = selectedId === node.id ? null : node.id"
          >
            {{ selectedId === node.id ? 'Fechar' : 'Editar' }}
          </Button>
        </div>
        <NodeEditor
          v-if="canWrite && selectedId === node.id"
          :map="content"
          :node="node"
          @rename="editor.apply(changeNode(content, node.id, { text: $event }))"
          @add="add($event, node.id)"
          @connect="editor.apply(connect(content, node.id, $event))"
          @disconnect="editor.apply(disconnect(content, node.id, $event))"
          @remove="editor.apply(removeNode(content, node.id))"
        />
      </li>
    </ul>

    <RecordLinks
      :class="subsectionClass"
      :record="{ kind: 'mindMaps', id: map.id }"
      :title="content.title"
      :can-edit="canWrite"
    />
  </section>
</template>
