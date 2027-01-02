import { defineStore } from 'pinia'
import { shallowRef } from 'vue'

export const UNDO_MS = 8_000
export const PLAIN_MS = 4_000

export interface Toast {
  text: string
  failed?: boolean
  undo?: () => Promise<void>
}

interface Versioned {
  id: string
  version: number
}

interface Removal<T extends Versioned> {
  /** Store que grava: a mensagem de erro sai dele para o aviso, sem aparecer duas vezes. */
  store: { actionError: string | null }
  /** Registros atuais, lidos na hora de desfazer. */
  list: () => readonly T[]
  remove: () => Promise<boolean>
  restore: (latest: T) => Promise<boolean>
  removed: string
  restored: string
}

/**
 * Versão que vale depois da exclusão. A leitura em tempo real pode ainda não ter chegado: aí é a
 * seguinte à que foi excluída.
 */
function afterRemoval<T extends Versioned>(list: readonly T[], record: T): T {
  const current = list.find((item) => item.id === record.id)
  return current && current.version > record.version
    ? current
    : { ...record, version: record.version + 1 }
}

/** Avisos curtos em lugar fixo (ADR-132). `app/ToastHost.vue` desenha; o próximo troca o anterior. */
export const useToastStore = defineStore('toast', () => {
  const current = shallowRef<Toast | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined

  function dismiss(): void {
    clearTimeout(timer)
    current.value = null
  }

  /** Com foco ou cursor em cima, o aviso espera. */
  function pause(): void {
    clearTimeout(timer)
  }

  /** Recomeça o tempo inteiro. Erro fica tanto quanto o Desfazer: costuma pedir uma leitura. */
  function resume(): void {
    clearTimeout(timer)
    if (!current.value) return
    const long = current.value.undo || current.value.failed
    timer = setTimeout(dismiss, long ? UNDO_MS : PLAIN_MS)
  }

  function show(toast: Toast): void {
    current.value = toast
    resume()
  }

  async function undo(): Promise<void> {
    const action = current.value?.undo
    dismiss()
    await action?.()
  }

  /** Grava e avisa se deu certo. Devolve se foi gravado. */
  async function report(
    store: { actionError: string | null },
    action: () => Promise<boolean>,
    done: Toast,
  ): Promise<boolean> {
    const ok = await action()
    show(ok ? done : { text: store.actionError ?? 'Não foi possível concluir.', failed: true })
    store.actionError = null
    return ok
  }

  /** Exclui algo que tem volta e oferece Desfazer. Devolve se a exclusão foi gravada. */
  async function removeWithUndo<T extends Versioned>(
    record: T,
    { store, list, remove, restore, removed, restored }: Removal<T>,
  ): Promise<boolean> {
    return report(store, remove, {
      text: removed,
      undo: async () => {
        await report(store, () => restore(afterRemoval(list(), record)), { text: restored })
      },
    })
  }

  return { current, show, dismiss, pause, resume, undo, report, removeWithUndo }
})
