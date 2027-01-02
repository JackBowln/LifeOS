<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { AudioLines } from 'lucide-vue-next'
import { useMusicStore } from '@/core/music/music.store'
import type { Lyrics } from '@/core/music/lrclib'
import { isOnTrack, lineAt, positionMs } from '@/core/music/lyrics-sync'
import Button from '@/shared/ui/Button.vue'

/**
 * Letra que destaca o verso atual e rola com a faixa do Spotify (ADR-176). Sem os tempos ou com outra
 * faixa, fica parada e diz por quê. O ajuste vale só enquanto a página está aberta.
 */
const props = defineProps<{ lyrics: Lyrics; trackId: string | null }>()
const music = useMusicStore()

const TICK_MS = 250
const STEP_MS = 500

const on = ref(false)
/** A pessoa rolou com a mão: a letra espera até ela voltar. */
const held = ref(false)
const shift = ref(0)
const now = ref(Date.now())
const root = ref<HTMLElement | null>(null)
const box = ref<HTMLElement | null>(null)

const onTrack = computed(() => !!props.trackId && isOnTrack(music.spotify, props.trackId))
const reason = computed(() => {
  if (props.lyrics.lines.length === 0)
    return 'Esta letra não tem o tempo dos versos, por isso não acompanha a música. Em Trocar letra, procure um registro com tempos.'
  if (!props.trackId)
    return 'Para a letra acompanhar a música, ligue esta música a uma faixa do Spotify em Editar.'
  // Ainda sem resposta do Spotify: não há o que explicar.
  if (!music.spotify || onTrack.value) return null
  return music.spotify.connected && !music.spotify.issue
    ? 'Para a letra acompanhar a música, toque esta faixa no Spotify. A mudança pode levar até 30 segundos para aparecer aqui.'
    : 'Para a letra acompanhar a música, conecte o Spotify em Música.'
})
const canFollow = computed(() => onTrack.value && reason.value === null)
const following = computed(() => on.value && canFollow.value)
const playing = computed(() => music.spotify?.state === 'playing')
const current = computed(() =>
  following.value
    ? lineAt(props.lyrics.lines, positionMs(music.spotify!, now.value) + shift.value)
    : -1,
)
const shiftText = computed(
  () =>
    `${shift.value > 0 ? '+' : ''}${(shift.value / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1 })} s`,
)

// Entre as consultas ao Spotify, o relógio do aparelho leva a posição adiante.
watch(
  () => following.value && playing.value,
  (run, _before, onCleanup) => {
    if (!run) return
    now.value = Date.now()
    const timer = setInterval(() => (now.value = Date.now()), TICK_MS)
    onCleanup(() => clearInterval(timer))
  },
  { immediate: true },
)

function reveal(): void {
  const area = box.value
  if (!area || held.value) return
  const line = area.querySelector<HTMLElement>('[aria-current]')
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  area.scrollTo({
    top: line ? line.offsetTop - area.clientHeight / 3 : 0,
    behavior: still ? 'instant' : 'smooth',
  })
}
watch([current, following, held], reveal, { flush: 'post' })

async function toggle(): Promise<void> {
  on.value = !on.value
  held.value = false
  if (!on.value) return
  await nextTick()
  root.value?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
}

/** O botão some ao ser usado: o foco vai para a letra. */
function release(): void {
  held.value = false
  box.value?.focus({ preventScroll: true })
}

const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']
function onKey(event: KeyboardEvent): void {
  if (SCROLL_KEYS.includes(event.key)) held.value = true
}
</script>

<template>
  <div ref="root" class="space-y-3">
    <p v-if="reason" class="text-sm text-muted-foreground">{{ reason }}</p>
    <div v-if="canFollow" class="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        :variant="on ? 'outline' : 'default'"
        :aria-pressed="on"
        class="aria-pressed:bg-accent aria-pressed:text-accent-foreground"
        @click="toggle"
      >
        <AudioLines class="size-4" aria-hidden="true" />Acompanhar a música
      </Button>
      <template v-if="on">
        <div class="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            aria-label="Atrasar a letra meio segundo"
            @click="shift -= STEP_MS"
            >−0,5 s</Button
          >
          <Button
            variant="outline"
            size="sm"
            aria-label="Adiantar a letra meio segundo"
            @click="shift += STEP_MS"
            >+0,5 s</Button
          >
          <span class="text-sm text-muted-foreground" role="status">Ajuste: {{ shiftText }}</span>
        </div>
        <span v-if="!playing" class="text-sm">Em pausa no Spotify.</span>
        <Button v-if="held" size="sm" @click="release">Voltar ao verso atual</Button>
      </template>
    </div>

    <!-- Sem região ao vivo: um anúncio a cada verso atrapalharia quem usa leitor de tela. -->
    <div
      v-if="following"
      ref="box"
      role="region"
      aria-label="Letra que acompanha a música"
      tabindex="0"
      class="relative max-h-[55dvh] overflow-y-auto overscroll-contain rounded-md text-lg leading-8"
      data-testid="letra"
      @wheel.passive="held = true"
      @touchmove.passive="held = true"
      @mousedown.self="held = true"
      @keydown="onKey"
    >
      <p
        v-for="(line, index) in lyrics.lines"
        :key="index"
        :aria-current="index === current ? 'true' : undefined"
        class="rounded-md px-2"
        :class="index === current ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'"
      >
        <template v-if="line.text">{{ line.text }}</template>
        <span v-else aria-hidden="true">♪</span>
      </p>
    </div>
    <p v-else class="text-base leading-7 whitespace-pre-line" data-testid="letra">
      {{ lyrics.text }}
    </p>
  </div>
</template>
