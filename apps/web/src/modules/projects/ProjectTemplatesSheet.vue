<script setup lang="ts">
import { computed, nextTick, ref, shallowRef } from 'vue'
import { TITLE_MAX, type SavedProjectTemplate } from '@lifeos/contracts'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import { useWorkStore } from '@/core/work/work.store'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import { emptyClass, ruledListClass } from '@/shared/ui/section.variants'

/** Modelos da pessoa: a lista e, dentro da mesma folha, o formulário de um deles (LIFE-103). */
const work = useWorkStore()
const toast = useToastStore()

const writing = ref(false)
const editing = shallowRef<SavedProjectTemplate | null>(null)
const name = ref('')
const description = ref('')
const tasks = ref('')
const error = ref<string | null>(null)

const templates = computed(() => work.templates.filter((template) => template.state === 'active'))

const {
  open: isOpen,
  dirty,
  dismiss,
  show,
} = useDraftSheet(() => [name.value, description.value, tasks.value])

function fill(template: SavedProjectTemplate | null): void {
  editing.value = template
  name.value = template?.name ?? ''
  description.value = template?.description ?? ''
  tasks.value = template?.tasks.join('\n') ?? ''
  error.value = null
  show()
}

function open(): void {
  if (isOpen.value) return
  writing.value = false
  fill(null)
}

async function write(template: SavedProjectTemplate | null): Promise<void> {
  fill(template)
  writing.value = true
  await nextTick()
  document.getElementById('modelo-nome')?.focus()
}

async function submit(): Promise<void> {
  error.value = null
  const input = {
    name: name.value,
    description: description.value,
    tasks: tasks.value
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0),
  }
  const ok = editing.value
    ? await work.updateTemplate(editing.value, input)
    : await work.createTemplate(input)
  if (!ok) {
    error.value = work.actionError
    return
  }
  toast.show({ text: editing.value ? 'Modelo atualizado.' : 'Modelo criado.' })
  writing.value = false
  fill(null)
}

async function remove(template: SavedProjectTemplate): Promise<void> {
  // Com a folha aberta, o Desfazer do aviso ficaria fora do alcance do teclado.
  isOpen.value = false
  await toast.removeWithUndo(template, {
    store: work,
    list: () => work.templates,
    remove: () => work.setTemplateState(template, 'deleted'),
    restore: (latest) => work.setTemplateState(latest, 'active'),
    removed: `Modelo ${template.name} enviado para a lixeira.`,
    restored: `Modelo ${template.name} restaurado.`,
  })
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    :title="writing ? (editing ? 'Editar modelo' : 'Novo modelo') : 'Meus modelos'"
    :submit-label="writing ? (editing ? 'Salvar modelo' : 'Criar modelo') : undefined"
    :dirty="dirty"
    :busy="writing && work.isBusy"
    :disabled="!work.ready"
    :error="error"
    @dismiss="dismiss"
    @submit="submit"
  >
    <template v-if="writing">
      <div class="space-y-1">
        <label for="modelo-nome" class="text-sm font-medium">Nome do modelo</label>
        <input
          id="modelo-nome"
          v-model="name"
          autocomplete="off"
          :maxlength="TITLE_MAX"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="modelo-descricao" class="text-sm font-medium">Descrição</label>
        <input id="modelo-descricao" v-model="description" :class="fieldClass" />
      </div>
      <div class="space-y-1">
        <label for="modelo-tarefas" class="text-sm font-medium">Tarefas, uma por linha</label>
        <textarea id="modelo-tarefas" v-model="tasks" rows="5" :class="areaClass" />
      </div>
    </template>
    <template v-else>
      <p class="text-sm text-muted-foreground">
        Um modelo cria um projeto com as tarefas listadas, todas em "A fazer".
      </p>
      <Button variant="outline" size="sm" :disabled="!work.ready" @click="write(null)"
        >Novo modelo</Button
      >
      <ul v-if="templates.length" :class="ruledListClass" class="text-sm">
        <li
          v-for="template in templates"
          :key="template.id"
          class="flex flex-wrap items-center justify-between gap-3 py-3"
        >
          <span class="min-w-0 break-words"
            >{{ template.name }} · {{ template.tasks.length }}
            {{ template.tasks.length === 1 ? 'tarefa' : 'tarefas' }}</span
          >
          <div class="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              :disabled="work.isBusy || !work.ready"
              :aria-label="`Editar modelo ${template.name}`"
              @click="write(template)"
              >Editar</Button
            >
            <Button
              variant="ghost"
              size="sm"
              :disabled="work.isBusy || !work.ready"
              :aria-label="`Enviar modelo ${template.name} para a lixeira`"
              @click="remove(template)"
              >Lixeira</Button
            >
          </div>
        </li>
      </ul>
      <p v-else :class="emptyClass">Você ainda não criou modelos.</p>
    </template>
  </FormSheet>
</template>
