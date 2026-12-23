<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { RESUME_NOTES_MAX, RESUME_TITLE_MAX, type Resume } from '@lifeos/contracts'
import { useApplicationsStore } from '@/core/career/applications.store'
import { resumeLabel, sortedResumes } from '@/core/career/applications.logic'
import Button from '@/shared/ui/Button.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'

/** Versões de currículo (ADR-118). Uma versão salva não muda: corrigir é salvar outra. */
const store = useApplicationsStore()

const title = ref('')
const url = ref('')
const notes = ref('')
const formError = ref<string | null>(null)
const feedback = ref<string | null>(null)
const showArchived = ref(false)
const notesInput = useTemplateRef<HTMLTextAreaElement>('notesInput')

const archivedCount = computed(
  () => store.resumes.filter((resume) => resume.state === 'archived').length,
)
const visible = computed(() =>
  sortedResumes(store.resumes).filter(
    (resume) => resume.state === 'active' || (showArchived.value && resume.state === 'archived'),
  ),
)

function usesText(resume: Resume): string {
  const uses = store.applications.filter(
    (application) => application.resumeId === resume.id && application.state !== 'deleted',
  ).length
  if (uses === 0) return 'sem candidaturas'
  return uses === 1 ? '1 candidatura' : `${uses} candidaturas`
}

function createdText(resume: Resume): string {
  return new Date(resume.createdAt).toLocaleDateString('pt-BR')
}

/** Os erros daqui aparecem junto do formulário, não no topo da página. */
function finish(ok: boolean, message: string): void {
  feedback.value = ok ? message : null
  formError.value = ok ? null : store.actionError
  store.clearActionError()
}

async function save(): Promise<void> {
  const ok = await store.createResume({ title: title.value, url: url.value, notes: notes.value })
  finish(ok, 'Versão do currículo salva.')
  if (!ok) return
  title.value = ''
  url.value = ''
  notes.value = ''
}

function startVersion(resume: Resume): void {
  title.value = resume.title
  url.value = ''
  notes.value = ''
  formError.value = null
  feedback.value = null
  notesInput.value?.focus()
}

async function setArchived(resume: Resume, archived: boolean): Promise<void> {
  const ok = await store.setResumeArchived(resume, archived)
  finish(ok, `${resumeLabel(resume)}: ${archived ? 'arquivado' : 'reativado'}.`)
}
</script>

<template>
  <section aria-labelledby="curriculos-titulo" :class="sectionClass" class="space-y-4">
    <h2 id="curriculos-titulo" :class="sectionTitleClass">Currículos</h2>
    <p class="text-sm text-muted-foreground">
      Repetir o nome cria a versão seguinte. Uma versão salva não muda, para a candidatura mostrar o
      que você enviou.
    </p>

    <form class="grid gap-3 sm:grid-cols-2" novalidate @submit.prevent="save">
      <div class="space-y-1">
        <label for="curriculo-nome" class="text-sm font-medium">Nome do currículo</label>
        <input
          id="curriculo-nome"
          v-model="title"
          type="text"
          :maxlength="RESUME_TITLE_MAX"
          placeholder="Ex.: Frontend em inglês"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="curriculo-link" class="text-sm font-medium">Link do arquivo (opcional)</label>
        <input
          id="curriculo-link"
          v-model="url"
          type="url"
          maxlength="500"
          placeholder="https://"
          aria-describedby="curriculo-link-ajuda"
          :class="fieldClass"
        />
        <p id="curriculo-link-ajuda" class="text-xs text-muted-foreground">
          Use um arquivo por versão: o LifeOS guarda só o link, não uma cópia.
        </p>
      </div>
      <div class="space-y-1 sm:col-span-2">
        <label for="curriculo-notas" class="text-sm font-medium">O que mudou (opcional)</label>
        <textarea
          id="curriculo-notas"
          ref="notesInput"
          v-model="notes"
          rows="2"
          :maxlength="RESUME_NOTES_MAX"
          :class="areaClass"
        />
      </div>
      <div class="sm:col-span-2">
        <Button type="submit" size="sm" :busy="store.isBusy" :disabled="!store.ready">
          Salvar versão
        </Button>
      </div>
    </form>
    <p v-if="formError" role="alert" class="text-sm text-destructive">{{ formError }}</p>
    <p v-if="feedback" role="status" class="text-sm text-muted-foreground">{{ feedback }}</p>

    <p v-if="visible.length === 0" :class="emptyClass">Nenhuma versão de currículo ativa.</p>
    <ul v-else aria-label="Versões de currículo" :class="ruledListClass" class="text-sm">
      <li
        v-for="resume in visible"
        :key="resume.id"
        class="flex flex-wrap items-center justify-between gap-2 py-2"
      >
        <div class="min-w-0 break-words">
          <span class="font-medium">{{ resumeLabel(resume) }}</span>
          <span class="block text-xs text-muted-foreground">
            {{ createdText(resume) }} · {{ usesText(resume)
            }}<template v-if="resume.state === 'archived'"> · arquivado</template>
          </span>
          <span v-if="resume.notes" class="block whitespace-pre-wrap text-xs">{{
            resume.notes
          }}</span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <a
            v-if="resume.url"
            :href="resume.url"
            target="_blank"
            rel="noopener noreferrer"
            :aria-label="`Abrir currículo ${resumeLabel(resume)}`"
            class="text-sm font-medium text-primary underline-offset-4 hover:underline"
            >Abrir</a
          >
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`Nova versão de ${resume.title} a partir da v${resume.number}`"
            @click="startVersion(resume)"
          >
            Nova versão
          </Button>
          <Button
            variant="ghost"
            size="sm"
            :aria-label="`${resume.state === 'archived' ? 'Reativar' : 'Arquivar'} currículo ${resumeLabel(resume)}`"
            :disabled="store.isBusy || !store.ready"
            @click="setArchived(resume, resume.state !== 'archived')"
          >
            {{ resume.state === 'archived' ? 'Reativar' : 'Arquivar' }}
          </Button>
        </div>
      </li>
    </ul>
    <Button
      v-if="archivedCount > 0"
      variant="ghost"
      size="sm"
      :aria-pressed="showArchived"
      @click="showArchived = !showArchived"
    >
      Mostrar arquivados ({{ archivedCount }})
    </Button>
  </section>
</template>
