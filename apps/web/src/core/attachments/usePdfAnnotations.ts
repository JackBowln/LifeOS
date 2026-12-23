import { computed, onScopeDispose, ref } from 'vue'
import {
  PdfAnnotationDraftSchema,
  PdfAnnotationSchema,
  searchKeyOf,
  type PdfAnnotation,
  type PdfAnnotationDraft,
} from '@lifeos/contracts'
import { useAuthStore } from '@/core/auth/auth.store'
import { controlFieldsFor } from '@/core/organization/organization.logic'
import { createOrg, subscribeOrg, updateOrg } from '@/core/organization/organization.repo'
import { ExpectedError, newRecordId } from '@/core/work/work.repo'
import { ValidationError } from '@/core/work/work.store'

/** Anotações de quem está lendo, num PDF (ADR-116). Duram enquanto o leitor está aberto. */
export function usePdfAnnotations(attachmentId: string) {
  const uid = useAuthStore().user?.uid ?? null
  const all = ref<PdfAnnotation[]>([])
  const error = ref<string | null>(null)
  const busy = ref(false)

  if (uid) {
    onScopeDispose(
      subscribeOrg(
        { uid },
        'pdfAnnotations',
        PdfAnnotationSchema,
        {
          onData(list) {
            all.value = list
          },
          onError() {
            error.value = 'Não foi possível carregar as anotações deste PDF.'
          },
        },
        { field: 'attachmentId', value: attachmentId },
      ),
    )
  }

  const annotations = computed(() =>
    all.value
      .filter((entry) => entry.state === 'active')
      .sort(
        (a, b) => a.page - b.page || a.start - b.start || a.createdAt.localeCompare(b.createdAt),
      ),
  )

  async function run(action: (by: string, now: string) => Promise<unknown>): Promise<boolean> {
    busy.value = true
    error.value = null
    try {
      if (!uid) throw new ValidationError('Entre na sua conta para continuar.')
      await action(uid, new Date().toISOString())
      return true
    } catch (cause) {
      const keepMessage = cause instanceof ValidationError || cause instanceof ExpectedError
      error.value = keepMessage ? cause.message : 'Não foi possível salvar a anotação agora.'
      return false
    } finally {
      busy.value = false
    }
  }

  function parse(input: Omit<PdfAnnotationDraft, 'attachmentId'>) {
    const result = PdfAnnotationDraftSchema.safeParse({ ...input, attachmentId })
    if (!result.success)
      throw new ValidationError(result.error.issues[0]?.message ?? 'Dados inválidos')
    return { ...result.data, searchKey: searchKeyOf(result.data.quote, result.data.note) }
  }

  const create = (input: Omit<PdfAnnotationDraft, 'attachmentId'>) =>
    run(async (by, now) => {
      const id = newRecordId()
      await createOrg({ uid: by }, 'pdfAnnotations', id, {
        ...controlFieldsFor({ ownerId: by }, id, by, now),
        ...parse(input),
      })
    })

  const write = (entry: PdfAnnotation, changes: (now: string) => Record<string, unknown>) =>
    run((by, now) =>
      updateOrg({ uid: by }, 'pdfAnnotations', entry.id, entry.version, changes(now), by, now),
    )

  const updateNote = (entry: PdfAnnotation, note: string) =>
    write(entry, () => {
      const { page, start, end, quote } = entry
      return parse({ page, start, end, quote, note })
    })

  /** Excluir é um estado, como nos outros registros: dá para desfazer. */
  const setDeleted = (id: string, deleted: boolean): Promise<boolean> => {
    // A versão muda ao excluir: desfazer precisa da mais nova.
    const entry = all.value.find((other) => other.id === id)
    if (!entry) return Promise.resolve(false)
    return write(entry, (now) => ({
      state: deleted ? 'deleted' : 'active',
      deletedAt: deleted ? now : null,
    }))
  }

  return { annotations, error, busy, create, updateNote, setDeleted }
}
