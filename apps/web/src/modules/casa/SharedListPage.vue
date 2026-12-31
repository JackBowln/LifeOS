<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import type { CasaSharedList } from '@lifeos/contracts'
import { CasaApiError, markSharedItemCall, readSharedListCall } from '@/core/casa/casa.repo'
import { linkUntil } from '@/core/casa/casa.shopping'
import Button from '@/shared/ui/Button.vue'
import { ruledListClass, sectionClass } from '@/shared/ui/section.variants'

/** Lista aberta por link, sem conta (ADR-154). Tudo passa pelo servidor: nada fica no aparelho. */
const POLL_MS = 15_000
const IDLE_MS = 30 * 60_000

// O token vem depois do #: essa parte do endereço não sai do navegador sozinha.
const token = useRoute().hash.slice(1)

const list = ref<CasaSharedList | null>(null)
const invalid = ref(!token)
const problem = ref<string | null>(null)
const paused = ref(false)
const reading = ref(false)

/** O que a pessoa quer em cada item ainda não confirmado pelo servidor. */
const wanted = ref(new Map<string, boolean>())
/** Itens tocados desde que a leitura em curso começou: a resposta dela pode ser anterior ao toque. */
let touched = new Set<string>()

const items = computed(() =>
  (list.value?.items ?? [])
    .map((item) => ({ ...item, bought: wanted.value.get(item.id) ?? item.bought }))
    .sort((a, b) => Number(a.bought) - Number(b.bought)),
)
const boughtCount = computed(() => items.value.filter(({ bought }) => bought).length)

function fail(cause: unknown): void {
  if (cause instanceof CasaApiError && cause.code === 'casa.link_invalid') {
    invalid.value = true
    list.value = null
    return
  }
  problem.value =
    cause instanceof Error ? cause.message : 'Não foi possível concluir agora. Tente de novo.'
}

async function read(): Promise<void> {
  if (reading.value || invalid.value) return
  reading.value = true
  touched = new Set(wanted.value.keys())
  try {
    const next = await readSharedListCall(token)
    const local = new Map(list.value?.items.map((item) => [item.id, item.bought]))
    list.value = {
      ...next,
      items: next.items.map((item) =>
        touched.has(item.id) ? { ...item, bought: local.get(item.id) ?? item.bought } : item,
      ),
    }
    problem.value = null
  } catch (cause) {
    fail(cause)
  } finally {
    reading.value = false
  }
}

/** Um envio por vez em cada item: com toques seguidos, vale o último. */
async function toggle(id: string, bought: boolean): Promise<void> {
  const sending = wanted.value.has(id)
  wanted.value.set(id, bought)
  touched.add(id)
  problem.value = null
  if (sending) return
  try {
    let sent: boolean
    do {
      sent = wanted.value.get(id)!
      await markSharedItemCall({ token, itemId: id, bought: sent })
      const item = list.value?.items.find((entry) => entry.id === id)
      if (item) item.bought = sent
    } while (wanted.value.get(id) !== sent)
  } catch (cause) {
    fail(cause)
    if (cause instanceof CasaApiError && cause.code === 'casa.item_gone' && list.value)
      list.value.items = list.value.items.filter((entry) => entry.id !== id)
  } finally {
    wanted.value.delete(id)
  }
}

// ---------- Consulta periódica ----------

let lastTouch = Date.now()
function tick(): void {
  if (document.hidden || paused.value) return
  if (Date.now() - lastTouch > IDLE_MS) paused.value = true
  else void read()
}
function resume(): void {
  lastTouch = Date.now()
  if (!paused.value) return
  paused.value = false
  void read()
}
function refresh(): void {
  paused.value = false
  void read()
}

function onVisible(): void {
  if (document.hidden) return
  lastTouch = Date.now()
  refresh()
}

/** Outro link colado na mesma aba só troca o que vem depois do #: a página não abriria de novo. */
const reload = () => window.location.reload()

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  void read()
  timer = setInterval(tick, POLL_MS)
  window.addEventListener('hashchange', reload)
  document.addEventListener('visibilitychange', onVisible)
  document.addEventListener('pointerdown', resume)
  document.addEventListener('keydown', resume)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  window.removeEventListener('hashchange', reload)
  document.removeEventListener('visibilitychange', onVisible)
  document.removeEventListener('pointerdown', resume)
  document.removeEventListener('keydown', resume)
})
</script>

<template>
  <main id="conteudo" tabindex="-1" class="mx-auto min-h-dvh w-full max-w-xl space-y-4 px-4 py-8">
    <template v-if="invalid">
      <h1 class="text-2xl font-semibold tracking-tight">Lista de compras</h1>
      <p role="alert">Este link não vale mais.</p>
      <p class="text-sm text-muted-foreground">Peça um link novo a quem enviou este.</p>
    </template>

    <template v-else-if="!list">
      <h1 class="text-2xl font-semibold tracking-tight">Lista de compras</h1>
      <template v-if="problem">
        <p role="alert" class="text-sm">{{ problem }}</p>
        <Button :busy="reading" @click="refresh">Tentar de novo</Button>
      </template>
      <p v-else role="status" class="text-sm text-muted-foreground">Carregando a lista…</p>
    </template>

    <template v-else>
      <header class="space-y-1">
        <h1 class="text-2xl font-semibold tracking-tight wrap-anywhere">{{ list.name }}</h1>
        <p class="text-sm text-muted-foreground">
          Marque o que já comprou: quem enviou a lista vê na hora.
        </p>
      </header>

      <section aria-label="Itens" :class="sectionClass" class="space-y-3">
        <template v-if="items.length">
          <p role="status" class="text-sm text-muted-foreground">
            {{ boughtCount }} de {{ items.length }} comprados
          </p>
          <ul :aria-label="list.name" :class="ruledListClass" class="text-sm">
            <li v-for="item in items" :key="item.id">
              <label class="flex min-h-11 cursor-pointer items-center gap-3 py-2">
                <input
                  type="checkbox"
                  class="size-5 shrink-0"
                  :checked="item.bought"
                  @change="toggle(item.id, ($event.target as HTMLInputElement).checked)"
                />
                <span
                  class="min-w-0 wrap-anywhere"
                  :class="item.bought ? 'text-muted-foreground line-through' : ''"
                >
                  {{ item.name }}
                  <span v-if="item.qty" class="text-muted-foreground">({{ item.qty }})</span>
                </span>
              </label>
            </li>
          </ul>
        </template>
        <p v-else class="text-sm text-muted-foreground">A lista está vazia.</p>
      </section>

      <p v-if="problem" role="alert" class="text-sm text-destructive">{{ problem }}</p>
      <p v-if="paused" role="status" class="text-sm">
        A atualização parou por falta de uso. Toque na tela para voltar.
      </p>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-sm text-muted-foreground">Link válido {{ linkUntil(list.expiresAt) }}.</p>
        <Button variant="outline" size="sm" @click="refresh">Atualizar</Button>
      </div>
      <p class="text-sm">
        <a href="/privacidade.html" class="text-primary underline underline-offset-4"
          >Privacidade</a
        >
      </p>
    </template>
  </main>
</template>
