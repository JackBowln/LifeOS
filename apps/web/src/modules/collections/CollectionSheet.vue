<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { COLLECTION_FIELDS_MAX, FIELD_TYPES, type Collection } from '@lifeos/contracts'
import { useOrganizationStore } from '@/core/organization/organization.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useSheet } from '@/core/ui/useSheet'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { emptyField, fieldFrom, fieldsFrom, TYPE_LABEL, type FieldDraft } from './collection-fields'

/**
 * Cria uma coleção com os campos dela ou acrescenta um campo a uma que já existe (ADR-041). Campos
 * só são acrescentados, para não perder valores já guardados.
 */
const organization = useOrganizationStore()
const toast = useToastStore()

/** Coleção que recebe o campo. Nula ao criar uma. */
const target = shallowRef<Collection | null>(null)
const name = ref('')
const description = ref('')
const drafts = ref<FieldDraft[]>([emptyField()])
const error = ref<string | null>(null)
const dirty = computed(() =>
  Boolean(
    name.value || description.value || drafts.value.some((draft) => draft.label || draft.options),
  ),
)
const { open: isOpen, dismiss } = useSheet(() => dirty.value)
const full = computed(() => (target.value?.fields.length ?? 0) >= COLLECTION_FIELDS_MAX)

function open(collection: Collection | null = null): void {
  if (isOpen.value) return
  target.value = collection
  name.value = description.value = ''
  drafts.value = [emptyField()]
  error.value = null
  isOpen.value = true
}

async function submit(): Promise<void> {
  error.value = null
  const collection = target.value
  const ok = collection
    ? await organization.addField(
        collection,
        fieldFrom(
          drafts.value[0]!,
          collection.fields.map((field) => field.key),
        ),
      )
    : await organization.createCollection({
        name: name.value,
        description: description.value,
        fields: fieldsFrom(drafts.value),
      })
  if (!ok) {
    error.value = organization.actionError
    return
  }
  isOpen.value = false
  toast.show({
    text: collection
      ? 'Campo adicionado. Os itens existentes ficam vazios nele.'
      : 'Coleção criada.',
  })
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    :title="target ? 'Acrescentar campo' : 'Nova coleção'"
    :submit-label="target ? 'Acrescentar campo' : 'Criar coleção'"
    :dirty="dirty"
    :busy="organization.isBusy"
    :disabled="!organization.workspaceReady || full"
    :error="error"
    @dismiss="dismiss"
    @submit="submit"
  >
    <template v-if="!target">
      <div class="space-y-1">
        <label for="colecao-nome" class="text-sm font-medium">Nome</label>
        <input
          id="colecao-nome"
          v-model="name"
          type="text"
          autocomplete="off"
          :class="fieldClass"
          maxlength="200"
          placeholder="Ex.: LPs"
        />
      </div>
      <div class="space-y-1">
        <label for="colecao-descricao" class="text-sm font-medium">Descrição (opcional)</label>
        <input
          id="colecao-descricao"
          v-model="description"
          type="text"
          :class="fieldClass"
          maxlength="2000"
        />
      </div>
    </template>
    <p v-else class="text-sm text-muted-foreground">
      {{
        full
          ? `Esta coleção já tem o máximo de ${COLLECTION_FIELDS_MAX} campos.`
          : `O campo entra em todos os itens de ${target.name}. Depois de criado, não pode ser removido.`
      }}
    </p>

    <fieldset v-if="!full" class="space-y-3">
      <legend :class="target ? 'sr-only' : 'text-sm font-medium'">
        {{ target ? 'Campo' : 'Campos dos itens' }}
      </legend>
      <div
        v-for="(draft, index) in drafts"
        :key="index"
        class="space-y-2"
        :class="index > 0 ? 'border-t border-border pt-3' : ''"
      >
        <div class="grid gap-2 sm:grid-cols-2">
          <div class="space-y-1">
            <label :for="`campo-rotulo-${index}`" class="text-sm font-medium">Nome do campo</label>
            <input
              :id="`campo-rotulo-${index}`"
              v-model="draft.label"
              type="text"
              autocomplete="off"
              :class="fieldClass"
              maxlength="60"
            />
          </div>
          <div class="space-y-1">
            <label :for="`campo-tipo-${index}`" class="text-sm font-medium">Tipo</label>
            <select :id="`campo-tipo-${index}`" v-model="draft.type" :class="fieldClass">
              <option v-for="option in FIELD_TYPES" :key="option" :value="option">
                {{ TYPE_LABEL[option] }}
              </option>
            </select>
          </div>
        </div>
        <div v-if="draft.type === 'enum'" class="space-y-1">
          <label :for="`campo-opcoes-${index}`" class="text-sm font-medium"
            >Opções (separe por vírgula)</label
          >
          <input
            :id="`campo-opcoes-${index}`"
            v-model="draft.options"
            type="text"
            :class="fieldClass"
          />
        </div>
        <Button
          v-if="drafts.length > 1"
          variant="ghost"
          size="sm"
          :aria-label="`Remover campo ${index + 1}`"
          @click="drafts.splice(index, 1)"
          >Remover</Button
        >
      </div>
      <Button
        v-if="!target"
        variant="outline"
        size="sm"
        :disabled="drafts.length >= COLLECTION_FIELDS_MAX"
        @click="drafts.push(emptyField())"
        >Adicionar campo</Button
      >
    </fieldset>
  </FormSheet>
</template>
