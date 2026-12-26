/**
 * Rascunho de nota (docs/PROMPT_EVOLUCAO_LIFEOS.md, seção 1). Sem Vue: a tela lê `snapshot()`, envia
 * edições com `edit()` e pede gravações com `tick()` (a cada 5 s) ou `flush()` (salvar, trocar de
 * nota, Cmd/Ctrl+S).
 *
 * Regras:
 * - Uma escrita por vez. Cada escrita leva uma cópia do conteúdo e a revisão que originou a edição.
 * - Sem mudança, nenhuma escrita. Texto digitado durante uma escrita continua pendente, não é apagado.
 * - Nota vai para a conta com título ou texto (a regra do Firestore exige um dos dois, ADR-108).
 * - O identificador nasce no primeiro conteúdo útil e não muda depois, então repetir a gravação
 *   nunca cria outra nota.
 * - Conflito e nota na lixeira param as gravações. Nada é sobrescrito sem decisão da pessoa.
 */

export interface NoteFields {
  title: string
  tags: string[]
  body: string
}

export type NoteSaveOutcome =
  | { kind: 'saved'; id: string; version: number }
  | { kind: 'conflict' }
  | { kind: 'trashed' }
  | { kind: 'failed' }

/** empty: sem conteúdo · local: só neste dispositivo (título e texto vazios) · pending: a gravar. */
export type NoteSyncStatus =
  'empty' | 'local' | 'pending' | 'saving' | 'saved' | 'conflict' | 'trashed' | 'failed'

export interface NoteSnapshot {
  id: string | null
  version: number | null
  fields: NoteFields
  status: NoteSyncStatus
  savedAt: Date | null
}

export interface NoteDraftDeps {
  save(input: { id: string; version: number | null; fields: NoteFields }): Promise<NoteSaveOutcome>
  newId(): string
  now(): Date
  onChange(): void
}

export interface NoteBase {
  id: string | null
  version: number | null
  fields: NoteFields
  /** Falso para cópia criada a partir de um conflito: ainda não existe na conta. */
  synced: boolean
}

export function copyOf(fields: NoteFields): NoteFields {
  return { title: fields.title, tags: [...fields.tags], body: fields.body }
}

/** Impressão do conteúdo: duas notas com o mesmo texto têm a mesma impressão. */
export function printOf(fields: NoteFields): string {
  return JSON.stringify([fields.title, fields.tags, fields.body])
}

export function hasContent(fields: NoteFields): boolean {
  return fields.title.trim() !== '' || fields.body.trim() !== ''
}

/** Linhas com texto, sem os sinais de título, lista, citação e tarefa do começo. */
function plainLines(body: string): string[] {
  return body
    .split('\n')
    .map((line) => line.replace(/^[\s#>*+-]+(\[[ xX]\] )?/, '').trim())
    .filter((line) => line !== '')
}

/** Nome para listas e botões. Sem título, o começo do texto diz qual é a nota. */
export function noteName({ title, body }: Pick<NoteFields, 'title' | 'body'>): string {
  if (title.trim()) return title
  const start = plainLines(body)[0]
  return start ? `Sem título: ${start.slice(0, 60)}` : 'Sem título'
}

/** Trecho para a lista, sem a marcação. Nota sem título já mostra a primeira linha no nome. */
export function noteSnippet({ title, body }: Pick<NoteFields, 'title' | 'body'>): string {
  return plainLines(body.slice(0, 1000))
    .slice(title.trim() ? 0 : 1)
    .join(' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[\[|\]\]|\*\*|~~|[*`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140)
}

export class NoteDraftSession {
  private id: string | null
  private version: number | null
  private fields: NoteFields
  private syncedPrint: string
  private status: NoteSyncStatus
  private savedAt: Date | null = null
  private chain: Promise<void> = Promise.resolve()

  constructor(
    private readonly deps: NoteDraftDeps,
    base: NoteBase,
  ) {
    // Conteúdo sem identificador (rascunho restaurado) ganha um agora, antes de qualquer gravação.
    this.id = base.id ?? (hasContent(base.fields) ? deps.newId() : null)
    this.version = base.version
    this.fields = copyOf(base.fields)
    this.syncedPrint = base.synced ? printOf(base.fields) : ''
    this.status = base.id ? 'saved' : 'empty'
    this.refreshStatus()
  }

  snapshot(): NoteSnapshot {
    return {
      id: this.id,
      version: this.version,
      fields: copyOf(this.fields),
      status: this.status,
      savedAt: this.savedAt,
    }
  }

  /** Registra o que a pessoa digitou. Não grava: isso fica para tick ou flush. */
  edit(next: NoteFields): void {
    this.fields = copyOf(next)
    if (this.id === null && hasContent(this.fields)) this.id = this.deps.newId()
    this.refreshStatus()
    this.deps.onChange()
  }

  /** Gravação do ciclo de 5 s: uma escrita, só se houver mudança. */
  tick(): Promise<void> {
    return this.enqueue(async () => {
      await this.writeOnce()
    })
  }

  /** Salvar de verdade: escreve até não restar mudança ou até uma falha/conflito. */
  flush(): Promise<void> {
    return this.enqueue(async () => {
      while (await this.writeOnce()) {
        // repete enquanto houver mudança e a última escrita foi aceita
      }
    })
  }

  /** Conflito: a pessoa escolhe a versão salva. A versão local continua no rascunho do dispositivo. */
  adoptRemote(remote: { version: number; fields: NoteFields }): void {
    this.version = remote.version
    this.fields = copyOf(remote.fields)
    this.syncedPrint = printOf(remote.fields)
    this.status = 'saved'
    this.savedAt = this.deps.now()
    this.refreshStatus()
    this.deps.onChange()
  }

  /** Conflito: o conteúdo local vira uma nota nova, com identificador novo, sem tocar na nota original. */
  detachAsCopy(): NoteBase {
    return { id: this.deps.newId(), version: null, fields: copyOf(this.fields), synced: false }
  }

  private isDirty(): boolean {
    return printOf(this.fields) !== this.syncedPrint
  }

  private canSync(): boolean {
    return hasContent(this.fields)
  }

  private canWrite(): boolean {
    if (this.status === 'conflict' || this.status === 'trashed') return false
    return this.id !== null && this.isDirty() && this.canSync()
  }

  private refreshStatus(): void {
    if (this.status === 'conflict' || this.status === 'trashed' || this.status === 'saving') return
    if (!this.isDirty()) {
      this.status = this.id !== null && this.syncedPrint !== '' ? 'saved' : 'empty'
      return
    }
    this.status = this.canSync() ? 'pending' : 'local'
  }

  private enqueue(job: () => Promise<void>): Promise<void> {
    const next = this.chain.then(job)
    this.chain = next.catch(() => undefined)
    return next
  }

  /** Uma escrita. Devolve verdadeiro só quando a conta aceitou a revisão enviada. */
  private async writeOnce(): Promise<boolean> {
    if (!this.canWrite() || this.id === null) return false
    const fields = copyOf(this.fields)
    const print = printOf(fields)
    const id = this.id
    const version = this.version
    this.status = 'saving'
    this.deps.onChange()

    let outcome: NoteSaveOutcome
    try {
      outcome = await this.deps.save({ id, version, fields })
    } catch {
      outcome = { kind: 'failed' }
    }

    if (outcome.kind !== 'saved') {
      this.status =
        outcome.kind === 'conflict' ? 'conflict' : outcome.kind === 'trashed' ? 'trashed' : 'failed'
      this.deps.onChange()
      return false
    }
    this.id = outcome.id
    this.version = outcome.version
    this.syncedPrint = print
    this.savedAt = this.deps.now()
    this.status = 'saved'
    this.refreshStatus()
    this.deps.onChange()
    return true
  }
}
