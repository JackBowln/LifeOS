<script setup lang="ts">
import { computed, ref } from 'vue'
import { RESUME_NOTES_MAX, RESUME_TITLE_MAX, type Resume } from '@lifeos/contracts'
import { useApplicationsStore } from '@/core/career/applications.store'
import { resumeLabel, sortedResumes } from '@/core/career/applications.logic'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import {
  emptyClass,
  ruledListClass,
  sectionClass,
  sectionTitleClass,
} from '@/shared/ui/section.variants'

/** Versões de currículo (ADR-118). Uma versão salva não muda: corrigir é salvar outra. */
const store = useApplicationsStore()
const toast = useToastStore()

const title = ref('')
const url = ref('')
const notes = ref('')
const formError = ref<string | null>(null)
const problem = ref<string | null>(null)
const versionOf = ref('')
const showArchived = ref(false)
const { open, dirty, dismiss, show, offline } = useDraftSheet(() => [
  title.value,
  url.value,
  notes.value,
])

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

/** O erro sai do store: no topo da página, ficaria repetido. */
function takeError(): string | null {
  const text = store.actionError
  store.clearActionError()
  return text
}

/** Uma versão nova já chega com o nome do currículo de onde partiu. */
function write(resumeTitle = ''): void {
  versionOf.value = resumeTitle
  title.value = resumeTitle
  url.value = ''
  notes.value = ''
  formError.value = null
  show()
}

async function save(): Promise<void> {
  formError.value = null
  const ok = await store.createResume({ title: title.value, url: url.value, notes: notes.value })
  if (!ok) {
    formError.value = takeError()
    return
  }
  open.value = false
  toast.show({ text: 'Versão do currículo salva.' })
}

async function setArchived(resume: Resume, archived: boolean): Promise<void> {
  const ok = await store.setResumeArchived(resume, archived)
  problem.value = ok ? null : takeError()
  if (ok) toast.show({ text: `${resumeLabel(resume)}: ${archived ? 'arquivado' : 'reativado'}.` })
}
</script>

<template>
  <section aria-labelledby="curriculos-titulo" :class="sectionClass" class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="curriculos-titulo" :class="sectionTitleClass">Currículos</h2>
      <Button variant="outline" size="sm" :disabled="!store.ready" @click="write()">
        Novo currículo
      </Button>
    </div>
    <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>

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
            @click="write(resume.title)"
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

    <FormSheet
      :open="open"
      :title="versionOf ? `Nova versão de ${versionOf}` : 'Novo currículo'"
      submit-label="Salvar versão"
      :dirty="dirty"
      :busy="store.isBusy"
      :disabled="!store.ready"
      :offline="offline"
      :error="formError"
      @dismiss="dismiss"
      @submit="save"
    >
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
      <div class="space-y-1">
        <label for="curriculo-notas" class="text-sm font-medium">O que mudou (opcional)</label>
        <textarea
          id="curriculo-notas"
          v-model="notes"
          rows="2"
          :maxlength="RESUME_NOTES_MAX"
          :class="areaClass"
        />
      </div>
      <p class="text-xs text-muted-foreground">
        Repetir o nome cria a versão seguinte. Uma versão salva não muda, para a candidatura mostrar
        o que você enviou.
      </p>
    </FormSheet>
  </section>
</template>
