import { computed, ref, shallowRef, watch } from 'vue'
import { MindMapDraftSchema, type MindMap } from '@lifeos/contracts'
import { ConflictError, ExpectedError } from '@/core/work/work.repo'
import { ValidationError } from '@/core/work/work.store'
import type { MapContent } from './mindmap.logic'
import { useMindMapsStore } from './mindmaps.store'

const SAVE_DELAY_MS = 600
/** Passos guardados para desfazer, só enquanto o mapa está aberto. */
const HISTORY_MAX = 100

const contentOf = ({ title, nodes, edges }: MindMap): MapContent => ({ title, nodes, edges })

/**
 * Edição de um mapa: mostra a mudança na hora, grava logo depois e guarda os passos para desfazer.
 * Uma gravação por vez, sempre sobre a última versão conhecida; edição de outra pessoa vira conflito,
 * nunca sobrescrita.
 */
export function useMapEditor(source: () => MindMap) {
  const store = useMindMapsStore()
  const content = shallowRef(contentOf(source()))
  const past = shallowRef<MapContent[]>([])
  const future = shallowRef<MapContent[]>([])
  const status = ref<'saved' | 'saving' | 'failed' | 'conflict'>('saved')
  const problem = ref<string | null>(null)
  /** Mapa que está sendo editado: o espaço dele vale mesmo se o ativo mudar. */
  const { id, workspaceId } = source()
  let version = source().version
  let stored = content.value
  let running: Promise<void> | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  const isDirty = () => content.value !== stored

  /** Troca o conteúdo pelo que está gravado. Os passos antigos desfariam a edição de outra pessoa. */
  function reload(): void {
    clearTimeout(timer)
    version = source().version
    content.value = stored = contentOf(source())
    past.value = []
    future.value = []
    status.value = 'saved'
    problem.value = null
  }

  function adoptNewer(): void {
    if (!running && !isDirty() && source().version > version) reload()
  }

  /** Grava até alcançar o que está na tela; para na primeira falha, sem perder a mudança. */
  async function write(): Promise<void> {
    while (isDirty()) {
      if (status.value === 'conflict') return
      status.value = 'saving'
      const sending = content.value
      try {
        version = await store.save({ id, workspaceId }, version, sending)
        stored = sending
      } catch (cause) {
        const conflict = cause instanceof ConflictError
        status.value = conflict ? 'conflict' : 'failed'
        problem.value = conflict
          ? 'O mapa mudou em outro aparelho ou por outra pessoa. As suas últimas mudanças não foram salvas.'
          : cause instanceof ValidationError || cause instanceof ExpectedError
            ? cause.message
            : 'Não foi possível salvar o mapa agora.'
        return
      }
    }
    status.value = 'saved'
    problem.value = null
  }

  /** Grava já. Termina quando a gravação em andamento, se houver, também terminar. */
  function flush(): Promise<void> {
    clearTimeout(timer)
    running ??= write().finally(() => {
      running = undefined
      adoptNewer()
    })
    return running
  }

  function schedule(): void {
    if (status.value === 'conflict') return
    status.value = 'saving'
    clearTimeout(timer)
    timer = setTimeout(() => void flush(), SAVE_DELAY_MS)
  }

  /** Aplica uma mudança. Conteúdo inválido não entra: devolve falso, com o motivo em `problem`. */
  function apply(next: MapContent): boolean {
    if (next === content.value) return true
    const result = MindMapDraftSchema.safeParse(next)
    if (!result.success) {
      problem.value = result.error.issues[0]?.message ?? 'Mudança inválida'
      return false
    }
    past.value = [...past.value, content.value].slice(-HISTORY_MAX)
    future.value = []
    content.value = result.data
    if (status.value !== 'conflict') problem.value = null
    schedule()
    return true
  }

  function undo(): void {
    const previous = past.value.at(-1)
    if (!previous) return
    past.value = past.value.slice(0, -1)
    future.value = [content.value, ...future.value]
    content.value = previous
    schedule()
  }

  function redo(): void {
    const [next, ...rest] = future.value
    if (!next) return
    future.value = rest
    past.value = [...past.value, content.value]
    content.value = next
    schedule()
  }

  watch(() => source().version, adoptNewer)

  return {
    content,
    status,
    problem,
    canUndo: computed(() => past.value.length > 0),
    canRedo: computed(() => future.value.length > 0),
    isDirty,
    apply,
    undo,
    redo,
    flush,
    reload,
  }
}
