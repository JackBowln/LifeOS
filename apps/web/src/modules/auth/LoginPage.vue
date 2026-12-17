<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { EmailSchema } from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { safeInternalPath } from '@/core/auth/guard'
import Button from '@/shared/ui/Button.vue'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const mode = ref<'signin' | 'signup'>('signin')
const name = ref('')
const email = ref('')
const password = ref('')
const notice = ref<string | null>(null)
const errors = reactive<{ name?: string; email?: string; password?: string }>({})

const unavailable = computed(() => auth.gate === 'unavailable')
const destination = computed(() =>
  safeInternalPath(typeof route.query.redirect === 'string' ? route.query.redirect : '/hoje'),
)

const inputClass =
  'h-11 w-full rounded-md border border-input bg-card px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none aria-[invalid=true]:border-destructive'

function clearErrors(): void {
  errors.name = undefined
  errors.email = undefined
  errors.password = undefined
}

function validate(): boolean {
  clearErrors()
  if (mode.value === 'signup' && name.value.trim().length < 2) {
    errors.name = 'Informe seu nome (pelo menos 2 caracteres).'
  }
  if (!EmailSchema.safeParse(email.value).success) {
    errors.email = 'Confira o formato do e-mail.'
  }
  if (mode.value === 'signup' && password.value.length < 8) {
    errors.password = 'Use pelo menos 8 caracteres.'
  }
  if (mode.value === 'signin' && password.value.length === 0) {
    errors.password = 'Digite sua senha.'
  }
  return !errors.name && !errors.email && !errors.password
}

async function submit(): Promise<void> {
  notice.value = null
  if (!validate()) return
  const ok =
    mode.value === 'signin'
      ? await auth.signInWithEmail(email.value.trim(), password.value)
      : await auth.signUpWithEmail(name.value.trim(), email.value.trim(), password.value)
  if (ok) {
    if (mode.value === 'signup') {
      notice.value = 'Conta criada. Enviamos um e-mail para você confirmar seu endereço.'
    }
    await router.replace(destination.value)
  }
}

async function continueWithGoogle(): Promise<void> {
  if (await auth.signInWithGoogle()) await router.replace(destination.value)
}

async function resetPassword(): Promise<void> {
  notice.value = null
  clearErrors()
  if (!EmailSchema.safeParse(email.value).success) {
    errors.email = 'Digite o e-mail da conta para receber o link.'
    return
  }
  if (await auth.requestPasswordReset(email.value.trim())) {
    notice.value = 'Se existir uma conta com este e-mail, enviamos um link para redefinir a senha.'
  }
}

function switchMode(next: 'signin' | 'signup'): void {
  mode.value = next
  notice.value = null
  clearErrors()
  auth.actionError = null
}
</script>

<template>
  <main id="conteudo" tabindex="-1" class="grid min-h-dvh place-items-center px-4 py-10">
    <div class="w-full max-w-sm space-y-6">
      <header class="space-y-2 text-center">
        <img src="/icon.svg" alt="" width="48" height="48" class="mx-auto size-12" />
        <h1 class="text-2xl font-semibold tracking-tight">
          {{ mode === 'signin' ? 'Entrar no LifeOS' : 'Criar sua conta' }}
        </h1>
        <p class="text-sm text-muted-foreground">
          Seus dados ficam no seu espaço pessoal. Você decide o que compartilhar.
        </p>
      </header>

      <section
        v-if="unavailable"
        role="status"
        class="space-y-3 rounded-lg border border-border bg-card p-5 text-sm"
      >
        <p class="font-medium">Contas indisponíveis neste modo</p>
        <p class="text-muted-foreground">
          Este ambiente não tem o Firebase configurado. O app funciona localmente, sem contas. Para
          entrar, configure as variáveis <code class="font-mono text-xs">VITE_FIREBASE_*</code> ou
          rode <code class="font-mono text-xs">pnpm emulators</code> e use o modo de
          desenvolvimento.
        </p>
        <RouterLink to="/hoje" class="font-medium text-primary underline-offset-4 hover:underline">
          Continuar sem conta
        </RouterLink>
      </section>

      <template v-else>
        <form class="space-y-4" novalidate @submit.prevent="submit">
          <div v-if="mode === 'signup'" class="space-y-1.5">
            <label for="nome" class="text-sm font-medium">Nome</label>
            <input
              id="nome"
              v-model="name"
              type="text"
              autocomplete="name"
              :class="inputClass"
              :aria-invalid="!!errors.name"
              aria-describedby="nome-erro"
            />
            <p v-if="errors.name" id="nome-erro" class="text-sm text-destructive">
              {{ errors.name }}
            </p>
          </div>

          <div class="space-y-1.5">
            <label for="email" class="text-sm font-medium">E-mail</label>
            <input
              id="email"
              v-model="email"
              type="email"
              inputmode="email"
              autocomplete="email"
              :class="inputClass"
              :aria-invalid="!!errors.email"
              aria-describedby="email-erro"
            />
            <p v-if="errors.email" id="email-erro" class="text-sm text-destructive">
              {{ errors.email }}
            </p>
          </div>

          <div class="space-y-1.5">
            <label for="senha" class="text-sm font-medium">Senha</label>
            <input
              id="senha"
              v-model="password"
              type="password"
              :autocomplete="mode === 'signin' ? 'current-password' : 'new-password'"
              :class="inputClass"
              :aria-invalid="!!errors.password"
              aria-describedby="senha-erro"
            />
            <p v-if="errors.password" id="senha-erro" class="text-sm text-destructive">
              {{ errors.password }}
            </p>
          </div>

          <p v-if="auth.actionError" role="alert" class="text-sm text-destructive">
            {{ auth.actionError }}
          </p>
          <p v-if="notice" role="status" class="text-sm text-success">{{ notice }}</p>

          <Button type="submit" size="lg" class="w-full" :disabled="auth.isBusy">
            {{ auth.isBusy ? 'Aguarde…' : mode === 'signin' ? 'Entrar' : 'Criar conta' }}
          </Button>

          <div class="flex items-center justify-between gap-3 text-sm">
            <button
              v-if="mode === 'signin'"
              type="button"
              class="font-medium text-primary underline-offset-4 hover:underline"
              @click="switchMode('signup')"
            >
              Criar uma conta
            </button>
            <button
              v-else
              type="button"
              class="font-medium text-primary underline-offset-4 hover:underline"
              @click="switchMode('signin')"
            >
              Já tenho conta
            </button>
            <button
              v-if="mode === 'signin'"
              type="button"
              class="text-muted-foreground underline-offset-4 hover:underline"
              :disabled="auth.isBusy"
              @click="resetPassword"
            >
              Esqueci minha senha
            </button>
          </div>
        </form>

        <div class="relative py-1">
          <div class="absolute inset-x-0 top-1/2 border-t border-border" aria-hidden="true" />
          <p class="relative mx-auto w-fit bg-background px-3 text-xs text-muted-foreground">ou</p>
        </div>

        <div class="space-y-3">
          <Button
            variant="outline"
            size="lg"
            class="w-full"
            :disabled="auth.isBusy"
            @click="continueWithGoogle"
          >
            Continuar com Google
          </Button>
          <Button variant="outline" size="lg" class="w-full" disabled aria-describedby="apple-nota">
            Continuar com Apple (indisponível)
          </Button>
          <p id="apple-nota" class="text-xs text-muted-foreground">
            O login com Apple depende de configuração no Apple Developer Program. Enquanto isso, use
            Google ou e-mail.
          </p>
        </div>
      </template>
    </div>
  </main>
</template>
