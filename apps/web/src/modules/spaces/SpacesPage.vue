<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import {
  WorkspaceNameSchema,
  EmailSchema,
  type CasaPerson,
  type InvitableRole,
  type Member,
  type PendingInvite,
} from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { env } from '@/core/config/env'
import { loadUnlinkedPeople } from '@/core/casa/casa.repo'
import { useSpacesStore, type SpaceSummary } from '@/core/spaces/spaces.store'
import { SpaceApiError, spacesApi, type CreatedInvite } from '@/core/spaces/spaces.api'
import { useConfirmStore } from '@/core/ui/confirm.store'
import { useDraftSheet } from '@/core/ui/useSheet'
import FormSheet from '@/shared/ui/FormSheet.vue'
import PageHeader from '@/shared/ui/PageHeader.vue'
import { compactFieldClass, fieldClass } from '@/shared/ui/field.variants'
import Button from '@/shared/ui/Button.vue'
import { ruledListClass, sectionClass, sectionTitleClass } from '@/shared/ui/section.variants'
import SpaceAudit from './SpaceAudit.vue'

const auth = useAuthStore()
const confirm = useConfirmStore()
const spaces = useSpacesStore()

const ROLE_LABEL: Record<string, string> = { owner: 'Dono', editor: 'Editor', viewer: 'Leitor' }
const INVITE_ROLE_OPTIONS: { value: InvitableRole; label: string; hint: string }[] = [
  { value: 'editor', label: 'Editor', hint: 'Cria e altera registros.' },
  { value: 'viewer', label: 'Leitor', hint: 'Apenas visualiza.' },
]

const feedback = ref<string | null>(null)
const error = ref<string | null>(null)
const busy = ref(false)

const newName = ref('')
const inviteEmail = ref('')
const inviteRole = ref<InvitableRole>('viewer')
const invite = ref<(CreatedInvite & { link: string; email: string; sent: boolean }) | null>(null)

/** Pessoas da Casa sem conta: quem aceitar o convite passa a ser a escolhida (ADR-089). */
const route = useRoute()
const casaPeople = ref<CasaPerson[]>([])
const casaPeopleError = ref(false)
const invitePersonId = ref('')

const formError = ref<string | null>(null)
const spaceSheet = useDraftSheet(() => newName.value)
const typedName = ref('')
const deleteSheet = useDraftSheet(() => typedName.value)
const inviteSheet = useDraftSheet(() => [inviteEmail.value, inviteRole.value, invitePersonId.value])

function writeSpace(): void {
  newName.value = ''
  formError.value = null
  spaceSheet.show()
}

/** `personId`: vindo da Casa, a pessoa já chega escolhida. */
function writeInvite(_event?: Event, personId = ''): void {
  inviteEmail.value = ''
  inviteRole.value = 'viewer'
  invitePersonId.value = personId
  formError.value = null
  inviteSheet.show()
}

const members = ref<Member[]>([])
/** Só o dono recebe (ADR-158). */
const pendingInvites = ref<PendingInvite[]>([])
const invitedByYou = ref<Record<string, string>>({})
const invitesError = ref<string | null>(null)
const membersError = ref<string | null>(null)

const active = computed<SpaceSummary | null>(() => spaces.activeSpace)
const isSharedActive = computed(() => active.value?.type === 'shared')
const isOwnerOfActive = computed(() => isSharedActive.value && active.value?.role === 'owner')

function roleLabel(role: string): string {
  return ROLE_LABEL[role] ?? role
}

async function loadMembers(): Promise<void> {
  members.value = []
  membersError.value = null
  if (!active.value || !isSharedActive.value) return
  try {
    members.value = await spaces.loadMembers(active.value.id)
  } catch {
    membersError.value = 'Não foi possível carregar os membros agora.'
  }
}

async function loadInvites(): Promise<void> {
  const spaceId = active.value?.id
  invitesError.value = null
  if (!spaceId || !isOwnerOfActive.value) {
    pendingInvites.value = []
    invitedByYou.value = {}
    return
  }
  try {
    const found = await spacesApi.listSpaceInvites(spaceId)
    if (active.value?.id !== spaceId) return
    pendingInvites.value = found.pending
    invitedByYou.value = found.invitedByYou
  } catch {
    if (active.value?.id === spaceId)
      invitesError.value = 'Não foi possível carregar os convites agora.'
  }
}

/** O dono reconhece quem ele convidou pelo e-mail; os outros só pela data de entrada. */
function memberName(member: Member): string {
  if (member.uid === auth.user?.uid) return 'Você'
  return invitedByYou.value[member.uid] ?? 'Outra pessoa'
}

async function loadCasaPeople(): Promise<void> {
  const spaceId = active.value?.id
  casaPeople.value = []
  casaPeopleError.value = false
  // O convite aberto é do espaço anterior.
  inviteSheet.open.value = false
  if (!spaceId || !isOwnerOfActive.value) return
  try {
    const people = await loadUnlinkedPeople(spaceId)
    // Trocar de espaço durante a leitura descarta a resposta antiga.
    if (active.value?.id !== spaceId) return
    casaPeople.value = people
    const invited = people.find((person) => person.id === route.query.pessoa)
    if (invited) writeInvite(undefined, invited.id)
  } catch {
    if (active.value?.id === spaceId) casaPeopleError.value = true
  }
}

watch(
  // O papel entra: receber ou passar a propriedade muda o que a tela mostra.
  () => `${active.value?.id}/${active.value?.type}/${active.value?.role}`,
  () => {
    invite.value = null
    deleteSheet.open.value = false
    pendingInvites.value = []
    invitedByYou.value = {}
    void loadMembers()
    void loadInvites()
    void loadCasaPeople()
  },
  { immediate: true },
)

/** Executa uma ação de espaço com feedback padronizado. */
async function perform(action: () => Promise<unknown>, success: string): Promise<boolean> {
  busy.value = true
  feedback.value = null
  error.value = null
  try {
    await action()
    feedback.value = success
    return true
  } catch (cause) {
    error.value =
      cause instanceof SpaceApiError ? cause.message : 'Não foi possível concluir agora.'
    return false
  } finally {
    busy.value = false
  }
}

/** O erro de criar ou convidar é da folha: na página, ficaria atrás dela. */
function moveErrorToSheet(): void {
  formError.value = error.value
  error.value = null
}

async function createSpace(): Promise<void> {
  const parsed = WorkspaceNameSchema.safeParse(newName.value)
  if (!parsed.success) {
    formError.value = parsed.error.issues[0]?.message ?? 'Nome inválido.'
    return
  }
  let createdId: string | null = null
  const ok = await perform(async () => {
    const result = await spacesApi.createSharedSpace(parsed.data)
    createdId = result.workspaceId
  }, 'Espaço criado e selecionado.')
  if (!ok) moveErrorToSheet()
  else if (createdId) {
    spaceSheet.open.value = false
    spaces.setActive(createdId)
  }
}

async function createInvite(): Promise<void> {
  if (!active.value) return
  const parsed = EmailSchema.safeParse(inviteEmail.value)
  if (!parsed.success) {
    formError.value = 'Confira o formato do e-mail do convite.'
    return
  }
  let created: CreatedInvite | null = null
  const ok = await perform(async () => {
    created = await spacesApi.createInvite({
      workspaceId: active.value!.id,
      email: parsed.data,
      role: inviteRole.value,
      ...(invitePersonId.value ? { casaPersonId: invitePersonId.value } : {}),
    })
  }, 'Convite criado. Copie o link agora: ele só é mostrado uma vez.')
  if (ok && created) {
    const result = created as CreatedInvite
    invite.value = {
      ...result,
      link: `${window.location.origin}/convite/${result.token}`,
      email: parsed.data,
      sent: false,
    }
    inviteSheet.open.value = false
    await loadInvites()
  } else moveErrorToSheet()
}

async function copyInviteLink(): Promise<void> {
  if (!invite.value) return
  try {
    await navigator.clipboard.writeText(invite.value.link)
    feedback.value = 'Link copiado.'
  } catch {
    feedback.value = 'Copie o link manualmente, selecionando o campo.'
  }
}

/** Só envia pelo toque de quem convidou. Se falhar, o link continua valendo e dá para repetir. */
async function sendInviteEmail(): Promise<void> {
  if (!active.value || !invite.value) return
  const current = invite.value
  const workspaceId = active.value.id
  const ok = await perform(async () => {
    // Quem confirmou o próprio e-mail há pouco ainda tem um token antigo, que o servidor recusa.
    await auth.refreshVerification()
    await spacesApi.sendInviteEmail({ workspaceId, token: current.token })
  }, `Convite enviado para ${current.email}.`)
  if (ok && invite.value === current) current.sent = true
}

async function revokeInvite(inviteId: string): Promise<void> {
  if (!active.value) return
  const workspaceId = active.value.id
  const ok = await perform(
    () => spacesApi.revokeInvite({ workspaceId, inviteId }),
    'Convite revogado. O link não funciona mais.',
  )
  if (ok && invite.value?.inviteId === inviteId) invite.value = null
  await loadInvites()
}

async function changeRole(member: Member, role: InvitableRole): Promise<void> {
  if (!active.value || member.role === role) return
  await perform(
    () =>
      spacesApi.changeMemberRole({ workspaceId: active.value!.id, targetUid: member.uid, role }),
    'Papel atualizado.',
  )
  await loadMembers()
}

async function removeMember(member: Member): Promise<void> {
  if (!active.value) return
  const workspaceId = active.value.id
  const accepted = await confirm.ask({
    title: 'Remover esta pessoa do espaço?',
    text: 'Ela perde o acesso imediatamente e só volta com um novo convite. As folgas que ela registrou aqui são apagadas; o resto fica no espaço.',
    action: 'Remover pessoa',
    destructive: true,
  })
  if (!accepted) return
  await perform(
    () => spacesApi.removeMember({ workspaceId, targetUid: member.uid }),
    'Pessoa removida do espaço.',
  )
  await loadMembers()
}

async function transferSpace(member: Member): Promise<void> {
  if (!active.value) return
  const { id, name } = active.value
  const accepted = await confirm.ask({
    title: `Passar "${name}" para ${memberName(member)}?`,
    text: 'Essa pessoa passa a ser a dona: convida, remove e pode excluir o espaço. Você vira editor e só volta a ser dono se ela devolver. Depois disso, você pode sair.',
    action: 'Passar propriedade',
    destructive: true,
  })
  if (!accepted) return
  await perform(
    () => spacesApi.transferSpace({ workspaceId: id, targetUid: member.uid }),
    'Propriedade transferida. Agora você é editor e pode sair do espaço.',
  )
}

function askDelete(): void {
  typedName.value = ''
  formError.value = null
  deleteSheet.show()
}

async function deleteSpace(): Promise<void> {
  if (!active.value) return
  const { id, name } = active.value
  if (typedName.value.trim() !== name) {
    formError.value = `Digite "${name}" para confirmar.`
    return
  }
  const ok = await perform(
    () => spacesApi.deleteSpace({ workspaceId: id, name }),
    `Espaço "${name}" excluído.`,
  )
  if (ok) deleteSheet.open.value = false
  else {
    moveErrorToSheet()
    await loadMembers()
  }
}

async function leaveSpace(space: SpaceSummary): Promise<void> {
  const accepted = await confirm.ask({
    title: `Sair de "${space.name}"?`,
    text: 'Você perde o acesso aos registros dele e só volta com um novo convite. As folgas que você registrou nele são apagadas; o resto fica com o espaço.',
    action: 'Sair do espaço',
    destructive: true,
  })
  if (!accepted) return
  await perform(() => spacesApi.leaveSpace(space.id), 'Você saiu do espaço.')
}

function selectSpace(space: SpaceSummary): void {
  spaces.setActive(space.id)
  feedback.value = `Espaço "${space.name}" selecionado.`
}

function dayLabel(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeZone: 'Europe/Lisbon',
  }).format(new Date(iso))
}

function expiryLabel(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Lisbon',
  }).format(new Date(iso))
}
</script>

<template>
  <div class="space-y-6">
    <PageHeader
      title="Espaços"
      description="Espaços separam o que é seu do que você compartilha. Espaços pessoais nunca são compartilhados."
    >
      <template v-if="auth.user" #actions>
        <Button size="sm" @click="writeSpace">
          <Plus class="size-4" aria-hidden="true" />Novo espaço
        </Button>
      </template>
    </PageHeader>

    <p v-if="spaces.error" role="alert" class="text-sm text-destructive">{{ spaces.error }}</p>
    <p v-if="feedback" role="status" class="text-sm text-success">{{ feedback }}</p>
    <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>

    <section aria-labelledby="meus-espacos" :class="sectionClass" class="space-y-3">
      <h2 id="meus-espacos" :class="sectionTitleClass">Seus espaços</h2>
      <p v-if="!auth.user" class="text-sm text-muted-foreground">
        Entre na sua conta para ver seus espaços.
      </p>
      <ul v-else-if="spaces.spaces.length" :class="ruledListClass">
        <li
          v-for="space in spaces.spaces"
          :key="space.id"
          class="flex flex-wrap items-center justify-between gap-3 py-3"
        >
          <div class="min-w-0">
            <p class="truncate text-sm font-medium">
              {{ space.name }}
              <span
                v-if="space.id === active?.id"
                class="ml-1 rounded-sm bg-accent px-1.5 text-xs text-accent-foreground"
              >
                Ativo
              </span>
            </p>
            <p class="text-xs text-muted-foreground">
              {{ space.type === 'personal' ? 'Pessoal' : 'Compartilhado' }} ·
              {{ roleLabel(space.role) }}
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <Button
              v-if="space.id !== active?.id"
              variant="outline"
              size="sm"
              @click="selectSpace(space)"
            >
              Usar este espaço
            </Button>
            <Button
              v-if="space.type === 'shared' && space.role !== 'owner'"
              variant="ghost"
              size="sm"
              :disabled="busy"
              @click="leaveSpace(space)"
            >
              Sair
            </Button>
          </div>
        </li>
      </ul>
      <p v-else class="text-sm text-muted-foreground">
        Seu espaço pessoal está sendo preparado. Ele aparece aqui em instantes.
      </p>
    </section>

    <section v-if="active" aria-labelledby="membros" :class="sectionClass" class="space-y-4">
      <div class="space-y-1">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="membros" :class="sectionTitleClass">Pessoas em "{{ active.name }}"</h2>
          <Button v-if="isOwnerOfActive" variant="outline" size="sm" @click="writeInvite">
            Convidar alguém
          </Button>
        </div>
        <p v-if="!isSharedActive" class="text-sm text-muted-foreground">
          Espaços pessoais são só seus. Crie um espaço compartilhado para convidar alguém.
        </p>
        <p v-if="active.assistantAt" class="text-sm text-muted-foreground">
          O assistente de IA pode ler este espaço, por decisão do dono. Perguntas de qualquer membro
          enviam ao Google os registros que servirem para responder.
        </p>
      </div>

      <template v-if="isSharedActive">
        <p v-if="membersError" role="alert" class="text-sm text-destructive">{{ membersError }}</p>
        <ul v-else :class="ruledListClass">
          <li
            v-for="member in members"
            :key="member.uid"
            class="flex flex-wrap items-center justify-between gap-3 py-3"
          >
            <p class="min-w-0 text-sm">
              <span class="break-all">{{ memberName(member) }}</span>
              <span class="text-muted-foreground">
                · {{ roleLabel(member.role) }} · desde {{ dayLabel(member.joinedAt) }}
              </span>
            </p>
            <div
              v-if="isOwnerOfActive && member.role !== 'owner'"
              class="flex flex-wrap items-center gap-2"
            >
              <label class="sr-only" :for="`papel-${member.uid}`">Papel</label>
              <select
                :id="`papel-${member.uid}`"
                :value="member.role"
                :class="compactFieldClass"
                :disabled="busy"
                @change="
                  changeRole(member, ($event.target as HTMLSelectElement).value as InvitableRole)
                "
              >
                <option
                  v-for="option in INVITE_ROLE_OPTIONS"
                  :key="option.value"
                  :value="option.value"
                >
                  {{ option.label }}
                </option>
              </select>
              <Button variant="ghost" size="sm" :disabled="busy" @click="transferSpace(member)">
                Tornar dono
              </Button>
              <Button variant="ghost" size="sm" :disabled="busy" @click="removeMember(member)">
                Remover
              </Button>
            </div>
          </li>
        </ul>

        <div
          v-if="isOwnerOfActive && invite"
          class="space-y-3 rounded-md border border-border bg-muted p-4"
        >
          <p class="text-sm font-medium">Link do convite</p>
          <div class="flex flex-col gap-2 sm:flex-row">
            <label for="link-convite" class="sr-only">Link do convite</label>
            <input
              id="link-convite"
              :value="invite.link"
              readonly
              :class="fieldClass"
              @focus="($event.target as HTMLInputElement).select()"
            />
            <div class="flex flex-wrap gap-2">
              <Button variant="outline" @click="copyInviteLink">Copiar</Button>
              <Button
                v-if="env.email"
                variant="outline"
                :disabled="busy || invite.sent"
                @click="sendInviteEmail"
              >
                {{ invite.sent ? 'Enviado' : 'Enviar por e-mail' }}
              </Button>
              <Button variant="ghost" :disabled="busy" @click="revokeInvite(invite.inviteId)"
                >Revogar</Button
              >
            </div>
          </div>
          <p class="text-xs text-muted-foreground">
            Válido até {{ expiryLabel(invite.expiresAt) }}.
          </p>
        </div>

        <div v-if="isOwnerOfActive && (pendingInvites.length || invitesError)" class="space-y-1">
          <h3 class="text-sm font-medium">Convites pendentes</h3>
          <p v-if="invitesError" role="alert" class="text-sm text-destructive">
            {{ invitesError }}
          </p>
          <ul v-else :class="ruledListClass" aria-label="Convites pendentes">
            <li
              v-for="item in pendingInvites"
              :key="item.inviteId"
              class="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div class="min-w-0 text-sm">
                <p>
                  <span class="break-all">{{ item.email }}</span>
                  <span class="text-muted-foreground"> · {{ roleLabel(item.role) }}</span>
                </p>
                <p class="text-xs text-muted-foreground">
                  Válido até {{ expiryLabel(item.expiresAt) }}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                :disabled="busy"
                :aria-label="`Revogar o convite de ${item.email}`"
                @click="revokeInvite(item.inviteId)"
              >
                Revogar
              </Button>
            </li>
          </ul>
        </div>
      </template>

      <SpaceAudit
        v-if="active.role === 'owner'"
        :key="active.id"
        :workspace-id="active.id"
        :role-label="roleLabel"
      />

      <div v-if="isOwnerOfActive" class="space-y-2 border-t border-border pt-4">
        <p class="text-sm text-muted-foreground">
          Para sair deste espaço, antes passe a propriedade em Tornar dono. Excluir encerra o espaço
          para todos.
        </p>
        <Button variant="outline" size="sm" :disabled="busy" @click="askDelete">
          Excluir espaço
        </Button>
      </div>
    </section>

    <FormSheet
      :open="spaceSheet.open.value"
      title="Novo espaço compartilhado"
      submit-label="Criar espaço"
      :dirty="spaceSheet.dirty.value"
      :busy="busy"
      :offline="spaceSheet.offline.value"
      :error="formError"
      @dismiss="spaceSheet.dismiss"
      @submit="createSpace"
    >
      <div class="space-y-1">
        <label for="nome-espaco" class="text-sm font-medium">Nome do espaço</label>
        <input
          id="nome-espaco"
          v-model="newName"
          type="text"
          placeholder="Ex.: Nossa casa"
          maxlength="60"
          :class="fieldClass"
        />
      </div>
    </FormSheet>

    <FormSheet
      :open="inviteSheet.open.value"
      :title="`Convidar para ${active?.name ?? 'o espaço'}`"
      submit-label="Criar convite"
      :dirty="inviteSheet.dirty.value"
      :busy="busy"
      :offline="inviteSheet.offline.value"
      :error="formError"
      @dismiss="inviteSheet.dismiss"
      @submit="createInvite"
    >
      <div class="space-y-1">
        <label for="convite-email" class="text-sm font-medium">E-mail da pessoa</label>
        <input
          id="convite-email"
          v-model="inviteEmail"
          type="email"
          autocomplete="off"
          :class="fieldClass"
        />
      </div>
      <div class="space-y-1">
        <label for="convite-papel" class="text-sm font-medium">Papel</label>
        <select id="convite-papel" v-model="inviteRole" :class="fieldClass">
          <option v-for="option in INVITE_ROLE_OPTIONS" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </div>

      <div v-if="casaPeople.length" class="space-y-1">
        <label for="convite-pessoa" class="text-sm font-medium">Quem é na Casa</label>
        <select id="convite-pessoa" v-model="invitePersonId" :class="fieldClass">
          <option value="">Ninguém: só acesso ao espaço</option>
          <option v-for="person in casaPeople" :key="person.id" :value="person.id">
            {{ person.name }}
          </option>
        </select>
        <p class="text-xs text-muted-foreground">
          Ao aceitar, a conta fica vinculada a essa pessoa. Compras e saldos não mudam.
        </p>
      </div>
      <p v-if="casaPeopleError" role="alert" class="text-sm text-destructive">
        Não foi possível carregar as pessoas da Casa. O convite ainda dá acesso ao espaço.
      </p>
      <p class="text-xs text-muted-foreground">
        O convite vale por 7 dias, funciona uma única vez e só é aceito pelo e-mail informado, com
        e-mail confirmado. Depois de criar,
        {{ env.email ? 'copie o link ou envie por e-mail.' : 'copie o link e envie você mesmo.' }}
      </p>
    </FormSheet>

    <FormSheet
      :open="deleteSheet.open.value"
      :title="`Excluir ${active?.name ?? 'o espaço'}`"
      submit-label="Excluir para sempre"
      destructive
      :dirty="deleteSheet.dirty.value"
      :busy="busy"
      :offline="deleteSheet.offline.value"
      :error="formError"
      @dismiss="deleteSheet.dismiss"
      @submit="deleteSpace"
    >
      <p class="text-sm">
        Apaga, para todos os membros, tudo o que está neste espaço: tarefas, notas, coleções, Casa,
        viagens, anexos e convites. <strong>Não dá para desfazer nem recuperar.</strong>
      </p>
      <div class="space-y-1">
        <label for="excluir-nome" class="text-sm font-medium">
          Digite "{{ active?.name }}" para confirmar
        </label>
        <input
          id="excluir-nome"
          v-model="typedName"
          type="text"
          autocomplete="off"
          :class="fieldClass"
        />
      </div>
    </FormSheet>
  </div>
</template>
