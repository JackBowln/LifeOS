<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'
import {
  CASA_GROUP_KINDS,
  CASA_MAX_PARTICIPANTS,
  CASA_MIN_MEMBERS,
  type CasaGroup,
  type CasaGroupKind,
} from '@lifeos/contracts'
import { useCasaStore } from '@/core/casa/casa.store'
import Button from '@/shared/ui/Button.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'

const props = defineProps<{ uid: string; canEdit: boolean }>()

const KIND_LABEL: Record<CasaGroupKind, string> = { couple: 'Casal', group: 'Grupo' }

const casa = useCasaStore()
const busy = ref(false)
const message = ref('')
const problem = ref('')
const editing = ref<CasaGroup | null>(null)
const form = reactive({ name: '', kind: 'couple' as CasaGroupKind, memberIds: [] as string[] })

/** Quem já é membro continua na lista mesmo desativado, para poder ser retirado. */
const choices = computed(() =>
  casa.people
    .filter((person) => person.active || editing.value?.memberIds.includes(person.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
)
const sorted = computed(() =>
  [...(casa.groups ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
)

function membersText(group: CasaGroup): string {
  return group.memberIds
    .map((id) => {
      const person = casa.peopleById.get(id)
      if (!person) return 'Pessoa removida'
      return person.active ? person.name : `${person.name} (inativa)`
    })
    .join(', ')
}

function reset(): void {
  editing.value = null
  problem.value = ''
  form.name = ''
  form.memberIds = []
}

function edit(group: CasaGroup): void {
  editing.value = group
  problem.value = ''
  message.value = ''
  form.name = group.name
  form.kind = group.kind
  form.memberIds = [...group.memberIds]
  document.getElementById('casa-grupo-nome')?.focus()
}

async function save(): Promise<void> {
  if (busy.value) return
  const name = form.name.trim()
  problem.value = ''
  message.value = ''
  const min = CASA_MIN_MEMBERS[form.kind]
  if (!name) problem.value = 'Informe um nome.'
  else if (form.memberIds.length < min)
    problem.value =
      min === 1 ? 'Escolha pelo menos uma pessoa.' : `Escolha pelo menos ${min} pessoas.`
  else if (form.memberIds.length > CASA_MAX_PARTICIPANTS)
    problem.value = `Escolha até ${CASA_MAX_PARTICIPANTS} pessoas.`
  if (problem.value) return
  const live = casa.groups?.find((group) => group.id === editing.value?.id)
  if (editing.value && live && live.version !== editing.value.version) {
    editing.value = live
    problem.value = `${live.name} mudou enquanto você editava (membros: ${membersText(live)}). Confira e salve de novo.`
    return
  }

  busy.value = true
  let saved = false
  try {
    await casa.saveGroup(
      editing.value,
      { name, kind: form.kind, memberIds: [...form.memberIds], active: true },
      props.uid,
    )
    reset()
    message.value = `${name}: salvo.`
    saved = true
  } catch {
    problem.value = 'Não foi possível salvar agora. Tente de novo.'
  } finally {
    busy.value = false
  }
  // Os campos ficam bloqueados ao gravar e perdem o foco: devolve ao primeiro.
  if (saved) await nextTick(() => document.getElementById('casa-grupo-nome')?.focus())
}

async function toggle(group: CasaGroup): Promise<void> {
  if (busy.value) return
  busy.value = true
  problem.value = ''
  message.value = ''
  try {
    const { name, kind, memberIds, active } = group
    await casa.saveGroup(group, { name, kind, memberIds, active: !active }, props.uid)
    if (editing.value?.id === group.id) reset()
    message.value = active ? `${name}: desativado.` : `${name}: reativado.`
  } catch {
    problem.value = 'Não foi possível atualizar agora. Tente de novo.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section aria-labelledby="casa-grupos" :class="sectionClass" class="space-y-3">
    <h2 id="casa-grupos" :class="sectionTitleClass">Casais e grupos</h2>
    <p v-if="canEdit" class="text-sm text-muted-foreground">
      Escolha um deles em Nova compra para dividir só entre os membros. Mudar um grupo não altera
      compras já registradas.
    </p>
    <p v-if="!casa.groups" class="text-sm text-muted-foreground">
      Casais e grupos não estão disponíveis agora.
    </p>
    <p v-else-if="canEdit && !casa.people.length" class="text-sm text-muted-foreground">
      Cadastre as pessoas primeiro.
    </p>
    <template v-else>
      <form v-if="canEdit" class="space-y-3" @submit.prevent="save">
        <fieldset :disabled="busy" class="flex flex-wrap items-end gap-3">
          <legend class="sr-only">Nome e tipo</legend>
          <div class="space-y-1">
            <label for="casa-grupo-nome" class="text-sm font-medium">Nome do casal ou grupo</label>
            <input
              id="casa-grupo-nome"
              v-model="form.name"
              :class="fieldClass"
              class="w-56"
              maxlength="60"
            />
          </div>
          <div class="space-y-1">
            <label for="casa-grupo-tipo" class="text-sm font-medium">Tipo</label>
            <select id="casa-grupo-tipo" v-model="form.kind" :class="fieldClass" class="w-32">
              <option v-for="kind in CASA_GROUP_KINDS" :key="kind" :value="kind">
                {{ KIND_LABEL[kind] }}
              </option>
            </select>
          </div>
        </fieldset>
        <fieldset :disabled="busy">
          <legend class="text-sm font-medium">Membros</legend>
          <div class="flex flex-wrap gap-x-4">
            <label
              v-for="person in choices"
              :key="person.id"
              class="flex min-h-9 items-center gap-2 text-sm pointer-coarse:min-h-11"
            >
              <input v-model="form.memberIds" type="checkbox" :value="person.id" />
              {{ person.name }}{{ person.active ? '' : ' (inativa)' }}
            </label>
          </div>
        </fieldset>
        <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
        <div class="flex flex-wrap gap-2">
          <Button type="submit" :busy="busy">
            {{ editing ? 'Salvar alterações' : 'Adicionar casal ou grupo' }}
          </Button>
          <Button v-if="editing" variant="ghost" @click="reset">Cancelar</Button>
        </div>
      </form>
      <p v-if="message" role="status" class="text-sm text-muted-foreground">{{ message }}</p>
      <ul v-if="sorted.length" :class="ruledListClass" class="text-sm">
        <li
          v-for="group in sorted"
          :key="group.id"
          class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2"
        >
          <span class="min-w-0">
            <span :class="group.active ? '' : 'text-muted-foreground line-through'">{{
              group.name
            }}</span>
            <span v-if="!canEdit && !group.active" class="text-muted-foreground"> (inativo)</span>
            <span class="block text-muted-foreground">
              {{ KIND_LABEL[group.kind] }}: {{ membersText(group) }}
            </span>
          </span>
          <span v-if="canEdit" class="flex flex-wrap gap-1">
            <Button
              v-if="group.active"
              variant="ghost"
              size="sm"
              :disabled="busy"
              @click="edit(group)"
            >
              Editar {{ group.name }}
            </Button>
            <Button variant="ghost" size="sm" :busy="busy" @click="toggle(group)">
              {{ group.active ? 'Desativar' : 'Reativar' }} {{ group.name }}
            </Button>
          </span>
        </li>
      </ul>
      <p v-else :class="emptyClass">Nenhum casal ou grupo cadastrado ainda.</p>
    </template>
  </section>
</template>
