<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth/web-extension'
import {
  INBOX_TEXT_MAX,
  InboxCaptureSchema,
  inboxCaptureHash,
  pageCaptureText,
  type InboxCapture,
} from '@lifeos/contracts'
import { authErrorMessage } from '@/core/auth/auth.errors'
import Button from '@/shared/ui/Button.vue'
import { areaClass, fieldClass } from '@/shared/ui/field.variants'
import { APP_URL, auth, loadWritableSpaces, saveCapture, type WritableSpace } from './firebase'

const LAST_SPACE_KEY = 'lifeos.extension.space.v1'

const page = ref<'loading' | 'ready' | 'unsupported'>('loading')
const text = ref('')
const url = ref('')

const user = ref<User | null>()
const spaces = ref<WritableSpace[]>()
const spaceId = ref('')
const email = ref('')
const password = ref('')
const busy = ref(false)
const error = ref<string | null>(null)
const savedIn = ref<string | null>(null)

onMounted(async () => {
  onAuthStateChanged(auth, (current) => {
    user.value = current
    spaces.value = undefined
    if (current) void loadSpaces(current.uid)
  })
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (tab?.id === undefined || !/^https?:/.test(tab.url ?? '')) {
    page.value = 'unsupported'
    return
  }
  url.value = tab.url!
  text.value = pageCaptureText(tab.title || tab.url!, await selectionOf(tab.id))
  page.value = 'ready'
})

/** Texto selecionado na página. O Chrome recusa em algumas (loja, PDF): aí vão só título e link. */
async function selectionOf(tabId: number): Promise<string> {
  try {
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => getSelection()?.toString() ?? '',
    })
    return frame?.result ?? ''
  } catch {
    return ''
  }
}

async function loadSpaces(uid: string): Promise<void> {
  try {
    const list = await loadWritableSpaces(uid)
    const last = localStorage.getItem(LAST_SPACE_KEY)
    spaceId.value = (list.find((space) => space.id === last) ?? list[0])?.id ?? ''
    spaces.value = list
  } catch {
    error.value = 'Não foi possível carregar seus espaços. Feche e abra a extensão.'
  }
}

/** Captura conferida pelo contrato; sem ela, a mensagem já está na tela. */
function readCapture(): InboxCapture | null {
  const parsed = InboxCaptureSchema.safeParse({ text: text.value, url: url.value, kind: 'link' })
  error.value = parsed.success ? null : (parsed.error.issues[0]?.message ?? null)
  return parsed.success ? parsed.data : null
}

async function openInApp(): Promise<void> {
  const capture = readCapture()
  if (!capture) return
  await chrome.tabs.create({ url: `${APP_URL}/caixa-de-entrada${inboxCaptureHash(capture)}` })
  window.close()
}

async function save(): Promise<void> {
  const capture = readCapture()
  const space = spaces.value?.find((entry) => entry.id === spaceId.value)
  if (!capture || !user.value || !space) return
  busy.value = true
  try {
    await saveCapture(user.value.uid, space.id, capture)
    localStorage.setItem(LAST_SPACE_KEY, space.id)
    savedIn.value = space.name
  } catch {
    error.value = 'Não foi possível salvar agora. Confira a conexão e tente de novo.'
  } finally {
    busy.value = false
  }
}

async function signIn(): Promise<void> {
  busy.value = true
  error.value = null
  try {
    await signInWithEmailAndPassword(auth, email.value.trim(), password.value)
    password.value = ''
  } catch (cause) {
    error.value = authErrorMessage(cause)
  } finally {
    busy.value = false
  }
}

async function leave(): Promise<void> {
  localStorage.removeItem(LAST_SPACE_KEY)
  error.value = null
  await signOut(auth)
}
</script>

<template>
  <main class="w-90 space-y-4 bg-background p-4 text-foreground">
    <h1 class="text-base font-semibold">Capturar no LifeOS</h1>

    <p v-if="page === 'unsupported'" role="status" class="text-sm text-muted-foreground">
      Esta página não pode ser capturada. Abra um site e tente de novo.
    </p>

    <p v-else-if="savedIn" role="status" class="text-sm text-success">
      Salvo na Caixa de entrada de {{ savedIn }}.
    </p>

    <template v-else-if="page === 'ready'">
      <div class="space-y-1">
        <label for="texto" class="text-sm font-medium">O que guardar</label>
        <textarea id="texto" v-model="text" :class="areaClass" :maxlength="INBOX_TEXT_MAX" />
        <p class="truncate text-xs text-muted-foreground" :title="url">{{ url }}</p>
      </div>

      <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>

      <form v-if="user" class="space-y-3" novalidate @submit.prevent="save">
        <p v-if="spaces?.length === 0" class="text-sm text-muted-foreground">
          Esta conta não pode gravar em nenhum espaço. Entre no LifeOS ao menos uma vez.
        </p>
        <div v-else class="space-y-1">
          <label for="espaco" class="text-sm font-medium">Espaço</label>
          <select id="espaco" v-model="spaceId" :class="fieldClass" :disabled="!spaces">
            <option v-for="space in spaces" :key="space.id" :value="space.id">
              {{ space.name }}
            </option>
          </select>
        </div>
        <Button type="submit" class="w-full" :busy="busy" :disabled="!spaceId">Salvar</Button>
      </form>

      <Button class="w-full" variant="outline" @click="openInApp"
        >Conferir e salvar no LifeOS</Button
      >

      <details v-if="user === null" class="text-sm">
        <summary class="cursor-pointer font-medium">Entrar para salvar sem sair da página</summary>
        <form class="mt-3 space-y-3" novalidate @submit.prevent="signIn">
          <div class="space-y-1">
            <label for="email" class="font-medium">E-mail</label>
            <input
              id="email"
              v-model="email"
              type="email"
              autocomplete="username"
              :class="fieldClass"
            />
          </div>
          <div class="space-y-1">
            <label for="senha" class="font-medium">Senha</label>
            <input
              id="senha"
              v-model="password"
              type="password"
              autocomplete="current-password"
              :class="fieldClass"
            />
          </div>
          <Button type="submit" class="w-full" :busy="busy">Entrar</Button>
          <p class="text-xs text-muted-foreground">
            Só usa o Google? Defina uma senha em Configurações, no LifeOS, ou use Conferir e salvar
            no LifeOS.
          </p>
        </form>
      </details>

      <p v-if="user" class="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span class="truncate">{{ user.email }}</span>
        <Button variant="ghost" size="sm" @click="leave">Sair</Button>
      </p>
    </template>
  </main>
</template>
