<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSpacesStore } from '@/core/spaces/spaces.store'
import Button from '@/shared/ui/Button.vue'

/** Avisa os membros de que o dono deixou o assistente de IA ler um espaço compartilhado (ADR-150). */
const STORAGE_KEY = 'lifeos.assistant-notice.seen'
const spaces = useSpacesStore()
const seen = ref<string[]>(read())

function read(): string[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((key) => typeof key === 'string') : []
  } catch {
    return []
  }
}

/** A chave leva a data: se o dono revogar e autorizar de novo, o aviso volta. */
const pending = computed(() =>
  spaces.spaces.flatMap(({ id, name, role, assistantAt }) => {
    const key = `${id}:${assistantAt}`
    return assistantAt && role !== 'owner' && !seen.value.includes(key) ? [{ key, name }] : []
  }),
)

function dismiss(): void {
  seen.value = [...seen.value, ...pending.value.map(({ key }) => key)]
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seen.value))
  } catch {
    // Sem armazenamento, o aviso volta na próxima vez.
  }
}
</script>

<template>
  <aside
    v-if="pending.length"
    aria-label="Aviso do assistente de IA"
    class="border-b border-border bg-accent text-sm text-accent-foreground"
  >
    <div
      class="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 md:px-8"
    >
      <p role="status" class="min-w-0 flex-1 basis-64 wrap-anywhere">
        O dono autorizou o assistente de IA em
        <strong class="font-semibold">{{ pending.map(({ name }) => name).join(', ') }}</strong>.
        Tarefas, projetos, caixa de entrada, notas e coleções de lá, inclusive o que você escreveu,
        podem ser enviados ao Google para responder a perguntas dos membros.
      </p>
      <Button variant="outline" size="sm" @click="dismiss">Entendi</Button>
    </div>
  </aside>
</template>
