<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref } from 'vue'
import Button from '@/shared/ui/Button.vue'

/**
 * Leitura de código de barras pela câmera (ADR-044). Só abre a câmera quando a pessoa pede, e
 * desliga ao achar o código, ao clicar em parar ou ao sair da tela. Sem suporte do navegador
 * (BarcodeDetector), a digitação manual continua disponível.
 */
const emit = defineEmits<{ detected: [code: string] }>()

interface DetectedBarcode {
  rawValue: string
}
interface Detector {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>
}
type DetectorConstructor = new (options: { formats: string[] }) => Detector

const supported =
  typeof window !== 'undefined' &&
  'BarcodeDetector' in window &&
  typeof navigator !== 'undefined' &&
  !!navigator.mediaDevices?.getUserMedia

const active = ref(false)
const message = ref<string | null>(null)
const video = ref<HTMLVideoElement | null>(null)
let stream: MediaStream | null = null
let timer: ReturnType<typeof setInterval> | undefined

function stop(): void {
  if (timer) clearInterval(timer)
  timer = undefined
  stream?.getTracks().forEach((track) => track.stop())
  stream = null
  if (video.value) video.value.srcObject = null
  active.value = false
}

async function start(): Promise<void> {
  message.value = null
  const Detector = (window as unknown as { BarcodeDetector: DetectorConstructor }).BarcodeDetector
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
  } catch {
    message.value = 'Câmera não autorizada. Digite o código.'
    return
  }
  active.value = true
  await nextTick()
  if (!video.value) {
    stop()
    return
  }
  video.value.srcObject = stream
  await video.value.play()
  const detector = new Detector({ formats: ['ean_13', 'ean_8', 'upc_a'] })
  timer = setInterval(async () => {
    if (!video.value) return
    try {
      const code = (await detector.detect(video.value))[0]?.rawValue
      if (code) {
        stop()
        emit('detected', code)
      }
    } catch {
      // Quadro sem código ou ainda não pronto: tenta no próximo ciclo.
    }
  }, 400)
}

onBeforeUnmount(stop)
</script>

<template>
  <div class="space-y-2">
    <Button v-if="supported && !active" variant="outline" size="sm" @click="start"
      >Ler com a câmera</Button
    >
    <Button v-if="active" variant="ghost" size="sm" @click="stop">Parar câmera</Button>
    <video
      v-show="active"
      ref="video"
      class="w-full max-w-xs rounded-md bg-black"
      muted
      playsinline
      aria-label="Imagem da câmera para ler o código de barras"
    />
    <p v-if="!supported" class="text-xs text-muted-foreground">
      Leitura pela câmera não é suportada neste navegador. Digite o código.
    </p>
    <p v-if="message" role="alert" class="text-sm text-destructive">{{ message }}</p>
  </div>
</template>
