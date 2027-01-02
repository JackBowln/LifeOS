<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { collection, getDocs } from 'firebase/firestore'
import type { IntegrationProvider } from '@lifeos/contracts'
import { readAttachment } from '@/core/attachments/attachments.repo'
import {
  buildExport,
  summaryText,
  type ExportSection,
  type ExportSummary,
} from '@/core/account/account-export'
import { useAuthStore } from '@/core/auth/auth.store'
import { env } from '@/core/config/env'
import { getFirebase } from '@/core/firebase/firebase'
import { disconnectIntegration } from '@/core/integrations/integrations.api'
import { fileSlug } from '@/core/organization/collection-io'
import { usePreferencesStore } from '@/core/preferences/preferences.store'
import { SpaceApiError, spacesApi } from '@/core/spaces/spaces.api'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import { useToastStore } from '@/core/ui/toast.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import { todayIn } from '@/core/work/work.logic'
import { downloadFile } from '@/shared/lib/download'
import { formatDateTime } from '@/shared/lib/format'
import Button from '@/shared/ui/Button.vue'
import FormSheet from '@/shared/ui/FormSheet.vue'
import { fieldClass } from '@/shared/ui/field.variants'
import { sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'

/** Baixar os dados e excluir a conta (LIFE-69, ADR-166). */
const auth = useAuthStore()
const spaces = useSpacesStore()
const preferences = usePreferencesStore()
const toast = useToastStore()
const router = useRouter()

const timeZone = computed(() => preferences.prefs.timeZone || env.defaultTimeZone)
const messageOf = (cause: unknown, fallback: string) =>
  cause instanceof SpaceApiError ? cause.message : fallback

// ---------- Exportar ----------

const progress = ref<string | null>(null)
const exported = ref<ExportSummary[]>([])
const missing = ref(0)
const exportError = ref<string | null>(null)

async function exportData(): Promise<void> {
  if (progress.value) return
  exportError.value = null
  exported.value = []
  progress.value = 'Reunindo os dados da conta…'
  try {
    const sections: ExportSection[] = [
      { name: 'Conta', folder: 'conta', part: await spacesApi.exportMyData() },
    ]
    for (const { id, name } of spaces.spaces) {
      progress.value = `Reunindo os dados de ${name}…`
      sections.push({
        name: `Espaço ${name}`,
        folder: `${fileSlug(name)}-${id}`,
        part: await spacesApi.exportMyData(id),
      })
    }
    const total = sections.reduce((sum, { part }) => sum + part.files.length, 0)
    let read = 0
    const now = new Date()
    const result = await buildExport(
      sections,
      async (path) => {
        progress.value = `Baixando anexos: ${++read} de ${total}…`
        return new Uint8Array(await (await readAttachment(path, '')).arrayBuffer())
      },
      formatDateTime(now.toISOString(), timeZone.value),
    )
    downloadFile(`lifeos-${todayIn(timeZone.value, now)}.zip`, result.content, 'application/zip')
    missing.value = result.missing.length
    exported.value = sections.map(({ name, part }) => ({
      name,
      records: part.documents.length,
      files: part.files.length,
    }))
  } catch (cause) {
    exportError.value = messageOf(cause, 'Não foi possível gerar o arquivo agora. Tente novamente.')
  } finally {
    progress.value = null
  }
}

// ---------- Excluir ----------

const email = computed(() => auth.user?.email ?? '')
const usesPassword = computed(() => auth.user?.providerIds.includes('password') ?? false)
const owned = computed(() =>
  spaces.spaces.filter(({ type, role }) => type === 'shared' && role === 'owner'),
)
const typedEmail = ref('')
const password = ref('')
const deleting = ref(false)
const deleteError = ref<string | null>(null)
const sheet = useDraftSheet(() => [typedEmail.value, password.value])

function askDelete(): void {
  typedEmail.value = ''
  password.value = ''
  deleteError.value = null
  // A janela do Google só abre no Safari se já estiver pronta na hora do toque.
  if (!usesPassword.value) auth.prepareGoogle()
  sheet.show()
}

/** Retira o acesso também no Google e no GitHub. Se um falhar, o servidor apaga o token mesmo assim. */
async function disconnectAll(uid: string): Promise<void> {
  const found = await getDocs(collection(getFirebase().db, `users/${uid}/integrations`))
  await Promise.allSettled(
    found.docs.map(({ id }) => disconnectIntegration({ provider: id as IntegrationProvider })),
  )
}

async function deleteAccount(): Promise<void> {
  const uid = auth.user?.uid
  if (!uid || deleting.value) return
  deleteError.value = null
  if (typedEmail.value.trim().toLowerCase() !== email.value.toLowerCase()) {
    deleteError.value = 'Digite o e-mail da sua conta para confirmar.'
    return
  }
  deleting.value = true
  try {
    if (!(await auth.reauthenticate(usesPassword.value ? password.value : undefined))) {
      deleteError.value = auth.actionError
      auth.actionError = null
      return
    }
    await disconnectAll(uid)
    await spacesApi.deleteMyAccount(email.value)
  } catch (cause) {
    deleteError.value = messageOf(cause, 'Não foi possível excluir agora. Tente novamente.')
    return
  } finally {
    deleting.value = false
  }
  sheet.open.value = false
  await auth.signOut()
  await router.replace('/entrar')
  toast.show({ text: 'Conta excluída.' })
}
</script>

<template>
  <section aria-labelledby="seus-dados" :class="sectionClass" class="space-y-4">
    <h2 id="seus-dados" :class="sectionTitleClass">Seus dados</h2>

    <div class="space-y-3">
      <p class="text-sm text-muted-foreground">
        Um arquivo .zip com os registros da conta e dos seus espaços, os anexos e a lista do que foi
        incluído. Ele traz dados privados: guarde em lugar seguro.
      </p>
      <Button variant="outline" :busy="progress !== null" @click="exportData">
        Baixar meus dados
      </Button>
      <p v-if="progress" role="status" class="text-sm text-muted-foreground">{{ progress }}</p>
      <p v-if="exportError" role="alert" class="text-sm text-destructive">{{ exportError }}</p>
      <div v-if="exported.length" role="status" class="space-y-1 text-sm">
        <p class="font-medium">Arquivo baixado com:</p>
        <ul class="list-disc pl-5 wrap-anywhere">
          <li v-for="item in exported" :key="item.name">{{ summaryText(item) }}</li>
        </ul>
        <p v-if="missing" class="text-destructive">
          {{ missing === 1 ? '1 anexo não baixou' : `${missing} anexos não baixaram` }}. A lista
          está em CONTEUDO.txt, dentro do arquivo.
        </p>
      </div>
    </div>

    <div class="space-y-3 border-t border-border pt-4">
      <h3 class="text-sm font-semibold">Excluir conta</h3>
      <p v-if="owned.length" class="text-sm text-muted-foreground">
        Você é dono de {{ owned.map(({ name }) => name).join(', ') }}. Antes de excluir a conta,
        passe a propriedade ou exclua o espaço em
        <RouterLink to="/espacos" class="font-medium underline underline-offset-4"
          >Espaços</RouterLink
        >.
      </p>
      <p v-else class="text-sm text-muted-foreground">
        Apaga os seus registros, anexos e conexões, e a própria conta. Não tem volta.
      </p>
      <Button variant="outline" :disabled="owned.length > 0" @click="askDelete">
        Excluir minha conta
      </Button>
    </div>

    <FormSheet
      :open="sheet.open.value"
      title="Excluir minha conta"
      :submit-label="usesPassword ? 'Excluir para sempre' : 'Entrar com Google e excluir'"
      destructive
      :dirty="sheet.dirty.value"
      :busy="deleting"
      :disabled="progress !== null"
      :offline="sheet.offline.value"
      :error="deleteError"
      @dismiss="sheet.dismiss"
      @submit="deleteAccount"
    >
      <p class="text-sm">
        Apaga tarefas, notas, hábitos, finanças, anexos, conexões e tudo o mais da sua conta. Não
        tem volta.
      </p>
      <p class="text-sm text-muted-foreground">
        O que você criou no espaço de outra pessoa continua com ela. Para ter uma cópia, baixe
        antes.
      </p>
      <Button variant="outline" size="sm" :busy="progress !== null" @click="exportData">
        Baixar meus dados antes
      </Button>
      <p v-if="progress" role="status" class="text-sm text-muted-foreground">{{ progress }}</p>
      <p v-else-if="exportError" class="text-sm text-destructive">{{ exportError }}</p>
      <p v-else-if="exported.length" role="status" class="text-sm">Arquivo baixado.</p>
      <div class="space-y-1">
        <label for="excluir-email" class="text-sm font-medium wrap-anywhere">
          Digite {{ email }} para confirmar
        </label>
        <input
          id="excluir-email"
          v-model="typedEmail"
          type="email"
          autocomplete="off"
          :class="fieldClass"
        />
      </div>
      <div v-if="usesPassword" class="space-y-1">
        <label for="excluir-senha" class="text-sm font-medium">Sua senha</label>
        <input
          id="excluir-senha"
          v-model="password"
          type="password"
          autocomplete="current-password"
          :class="fieldClass"
        />
      </div>
      <p v-else class="text-sm text-muted-foreground">
        O Google vai pedir que você entre de novo, na mesma conta.
      </p>
    </FormSheet>
  </section>
</template>
