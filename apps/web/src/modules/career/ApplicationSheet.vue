<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import {
  APPLICATION_STAGES,
  WORK_MODELS,
  type Application,
  type ApplicationStage,
  type WorkModel,
} from '@lifeos/contracts'
import {
  STAGE_LABEL,
  WORK_MODEL_LABEL,
  isSentStage,
  resumeLabel,
  sortedResumes,
} from '@/core/career/applications.logic'
import { useApplicationsStore } from '@/core/career/applications.store'
import { env } from '@/core/config/env'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import { todayIn } from '@/core/work/work.logic'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'

/** Cria ou edita uma candidatura (LIFE-103). */
const store = useApplicationsStore()
const toast = useToastStore()
const preferences = usePreferencesStore()

const editing = shallowRef<Application | null>(null)
const company = ref('')
const role = ref('')
const url = ref('')
const location = ref('')
const workModel = ref<WorkModel>('indefinido')
const salaryText = ref('')
const contact = ref('')
const stage = ref<ApplicationStage>('salva')
const appliedAt = ref('')
const lastContactAt = ref('')
const resumeId = ref('')
const notes = ref('')
const error = ref<string | null>(null)

/** Versões que dá para escolher: as ativas e a que a candidatura já usa, mesmo arquivada. */
const resumeOptions = computed(() =>
  sortedResumes(store.resumes).filter(
    (resume) => resume.state === 'active' || resume.id === resumeId.value,
  ),
)

/** Etapa de envio sem data: a de hoje vira o envio, para o follow-up contar. */
function fillAppliedAt(): void {
  if (isSentStage(stage.value) && !appliedAt.value)
    appliedAt.value = todayIn(preferences.prefs.timeZone || env.defaultTimeZone)
}

function draft() {
  return {
    company: company.value,
    role: role.value,
    url: url.value,
    location: location.value,
    workModel: workModel.value,
    salaryText: salaryText.value,
    contact: contact.value,
    stage: stage.value,
    appliedAt: appliedAt.value || null,
    lastContactAt: lastContactAt.value || null,
    resumeId: resumeId.value || null,
    notes: notes.value,
  }
}
const { open: isOpen, dirty, dismiss, show, offline } = useDraftSheet(draft)

function open(application: Application | null = null): void {
  if (isOpen.value) return
  editing.value = application
  company.value = application?.company ?? ''
  role.value = application?.role ?? ''
  url.value = application?.url ?? ''
  location.value = application?.location ?? ''
  workModel.value = application?.workModel ?? 'indefinido'
  salaryText.value = application?.salaryText ?? ''
  contact.value = application?.contact ?? ''
  stage.value = application?.stage ?? 'salva'
  appliedAt.value = application?.appliedAt ?? ''
  lastContactAt.value = application?.lastContactAt ?? ''
  resumeId.value = application?.resumeId ?? ''
  notes.value = application?.notes ?? ''
  error.value = null
  show()
}

async function submit(): Promise<void> {
  error.value = null
  // O registro pode ter mudado em outro aparelho: vale a versão mais recente.
  const current = store.applications.find(({ id }) => id === editing.value?.id) ?? editing.value
  const ok = current
    ? await store.updateApplication(current, draft())
    : await store.createApplication(draft())
  if (!ok) {
    // O erro é desta folha: na página, ficaria repetido atrás dela.
    error.value = store.actionError
    store.clearActionError()
    return
  }
  isOpen.value = false
  toast.show({ text: current ? 'Candidatura salva.' : 'Candidatura criada.' })
}

defineExpose({ open })
</script>

<template>
  <FormSheet
    :open="isOpen"
    :title="editing ? 'Editar candidatura' : 'Nova candidatura'"
    :submit-label="editing ? 'Salvar candidatura' : 'Criar candidatura'"
    :dirty="dirty"
    :busy="store.isBusy"
    :disabled="!store.ready"
    :offline="offline"
    :error="error"
    @dismiss="dismiss"
    @submit="submit"
  >
    <div class="grid gap-3 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="carreira-empresa" class="text-sm font-medium">Empresa</label>
        <input
          id="carreira-empresa"
          v-model="company"
          type="text"
          maxlength="120"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="carreira-vaga" class="text-sm font-medium">Vaga</label>
        <input id="carreira-vaga" v-model="role" type="text" maxlength="120" :class="fieldClass" />
      </div>
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="carreira-etapa" class="text-sm font-medium">Etapa</label>
        <select id="carreira-etapa" v-model="stage" :class="fieldClass" @change="fillAppliedAt">
          <option v-for="option in APPLICATION_STAGES" :key="option" :value="option">
            {{ STAGE_LABEL[option] }}
          </option>
        </select>
      </div>
      <div class="space-y-1">
        <label for="carreira-modelo" class="text-sm font-medium">Modelo de trabalho</label>
        <select id="carreira-modelo" v-model="workModel" :class="fieldClass">
          <option v-for="option in WORK_MODELS" :key="option" :value="option">
            {{ WORK_MODEL_LABEL[option] }}
          </option>
        </select>
      </div>
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="carreira-envio" class="text-sm font-medium">Data do envio</label>
        <input id="carreira-envio" v-model="appliedAt" type="date" :class="fieldClass" />
      </div>
      <div class="space-y-1">
        <label for="carreira-ultimo-contato" class="text-sm font-medium">Último contato</label>
        <input
          id="carreira-ultimo-contato"
          v-model="lastContactAt"
          type="date"
          :class="fieldClass"
        />
      </div>
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="carreira-local" class="text-sm font-medium">Local</label>
        <input
          id="carreira-local"
          v-model="location"
          type="text"
          maxlength="120"
          :class="fieldClass"
          placeholder="Ex.: Lisboa, Porto"
        />
      </div>
      <div class="space-y-1">
        <label for="carreira-faixa" class="text-sm font-medium">Faixa salarial</label>
        <input
          id="carreira-faixa"
          v-model="salaryText"
          type="text"
          maxlength="120"
          :class="fieldClass"
          placeholder="Como está na vaga"
        />
      </div>
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <div class="space-y-1">
        <label for="carreira-link" class="text-sm font-medium">Link da vaga</label>
        <input
          id="carreira-link"
          v-model="url"
          type="url"
          maxlength="500"
          :class="fieldClass"
          placeholder="https://"
        />
      </div>
      <div class="space-y-1">
        <label for="carreira-contato" class="text-sm font-medium">Contato</label>
        <input
          id="carreira-contato"
          v-model="contact"
          type="text"
          maxlength="120"
          :class="fieldClass"
          placeholder="Recrutadora, e-mail ou canal"
        />
      </div>
    </div>

    <div class="space-y-1">
      <label for="carreira-curriculo" class="text-sm font-medium">Currículo usado</label>
      <select id="carreira-curriculo" v-model="resumeId" :class="fieldClass">
        <option value="">Não informado</option>
        <option v-for="resume in resumeOptions" :key="resume.id" :value="resume.id">
          {{ resumeLabel(resume) }}
        </option>
      </select>
      <p v-if="resumeOptions.length === 0" class="text-xs text-muted-foreground">
        Salve uma versão na aba Currículos para escolher aqui.
      </p>
    </div>

    <div class="space-y-1">
      <label for="carreira-notas" class="text-sm font-medium">Notas</label>
      <textarea id="carreira-notas" v-model="notes" maxlength="2000" :class="areaClass" />
    </div>

    <p class="text-xs text-muted-foreground">
      Escolher uma etapa de envio sem data usa a data de hoje como envio.
    </p>
  </FormSheet>
</template>
