import { describe, expect, it } from 'vitest'
import {
  NoteDraftSession,
  copyOf,
  hasContent,
  noteName,
  noteSnippet,
  type NoteFields,
  type NoteSaveOutcome,
} from './note-draft'

const EMPTY: NoteFields = { title: '', tags: [], body: '' }

interface Harness {
  session: NoteDraftSession
  saves: { id: string; version: number | null; fields: NoteFields }[]
  respond: (outcome: NoteSaveOutcome) => void
  changes: () => number
  inFlight: () => number
}

/**
 * Sessão com gravação controlada: cada chamada de save fica pendente até respond(), para simular
 * rede lenta e digitação durante a escrita.
 */
function harness(
  base?: Partial<{
    id: string | null
    version: number | null
    fields: NoteFields
    synced: boolean
  }>,
): Harness {
  const saves: Harness['saves'] = []
  const waiting: ((outcome: NoteSaveOutcome) => void)[] = []
  let counter = 0
  let changes = 0
  let now = new Date('2026-12-18T10:00:00.000Z')
  const session = new NoteDraftSession(
    {
      save(input) {
        saves.push({ id: input.id, version: input.version, fields: copyOf(input.fields) })
        return new Promise<NoteSaveOutcome>((resolve) => waiting.push(resolve))
      },
      newId: () => `nota-${++counter}`,
      now: () => now,
      onChange: () => {
        changes += 1
      },
    },
    {
      id: base?.id ?? null,
      version: base?.version ?? null,
      fields: base?.fields ?? EMPTY,
      synced: base?.synced ?? true,
    },
  )
  return {
    session,
    saves,
    respond(outcome) {
      const resolve = waiting.shift()
      if (!resolve) throw new Error('nenhuma gravação em andamento')
      if (outcome.kind === 'saved') now = new Date(now.getTime() + 1000)
      resolve(outcome)
    },
    changes: () => changes,
    inFlight: () => waiting.length,
  }
}

/** Espera o próximo ciclo de microtarefas para a fila de gravação andar. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}

describe('rascunho de nota: gravações', () => {
  it('sem mudança, nenhuma escrita, nem no ciclo de 5 s', async () => {
    const h = harness({ id: 'n1', version: 3, fields: { title: 'Casa', tags: [], body: 'x' } })
    await h.session.tick()
    await h.session.tick()
    expect(h.saves).toHaveLength(0)
    expect(h.session.snapshot().status).toBe('saved')
  })

  it('16 s de digitação com ciclo de 5 s geram 3 gravações, nunca duas ao mesmo tempo', async () => {
    const h = harness()
    let text = ''
    for (let second = 1; second <= 16; second++) {
      text += 'a'
      h.session.edit({ title: 'Ideia', tags: [], body: text })
      if (second % 5 === 0) {
        const tick = h.session.tick()
        await settle()
        expect(h.inFlight()).toBe(1)
        h.respond({ kind: 'saved', id: 'nota-1', version: h.saves.length - 1 })
        await tick
      }
    }
    expect(h.saves).toHaveLength(3)
    expect(h.saves.map((save) => save.fields.body.length)).toEqual([5, 10, 15])
  })

  it('pausa sem digitar não grava; a próxima gravação só sai com mudança', async () => {
    const h = harness()
    h.session.edit({ title: 'Ideia', tags: [], body: 'a' })
    const first = h.session.tick()
    await settle()
    h.respond({ kind: 'saved', id: 'nota-1', version: 0 })
    await first
    await h.session.tick()
    expect(h.saves).toHaveLength(1)
  })

  it('nota sem título vai para a conta quando tem texto (LIFE-21)', async () => {
    const h = harness()
    h.session.edit({ title: '', tags: [], body: 'só corpo' })
    const write = h.session.tick()
    await settle()
    expect(h.saves).toHaveLength(1)
    h.respond({ kind: 'saved', id: 'nota-1', version: 0 })
    await write
    expect(h.session.snapshot().status).toBe('saved')
  })

  it('esvaziar título e texto não grava: a versão da conta continua como estava', async () => {
    const h = harness({ id: 'n1', version: 2, fields: { title: 'A', tags: [], body: 'x' } })
    h.session.edit({ title: ' ', tags: [], body: '\n' })
    await h.session.flush()
    expect(h.saves).toHaveLength(0)
    expect(h.session.snapshot().status).toBe('local')
  })

  it.each([
    [{ title: 'Casa', body: 'x' }, 'Casa'],
    [{ title: '', body: '\n\n## Comprar pão\nleite' }, 'Sem título: Comprar pão'],
    [{ title: '', body: '- [ ] ligar' }, 'Sem título: ligar'],
    [{ title: ' ', body: '---' }, 'Sem título'],
  ])('nome de %j na lista: %s', (fields, expected) => {
    expect(noteName(fields)).toBe(expected)
  })

  it('o identificador nasce no primeiro conteúdo e não muda nas gravações seguintes', async () => {
    const h = harness()
    h.session.edit({ title: 'T', tags: [], body: '' })
    const firstId = h.session.snapshot().id
    const first = h.session.tick()
    await settle()
    h.respond({ kind: 'saved', id: firstId!, version: 0 })
    await first
    h.session.edit({ title: 'T2', tags: [], body: '' })
    const second = h.session.tick()
    await settle()
    h.respond({ kind: 'saved', id: firstId!, version: 1 })
    await second
    expect(h.saves.map((save) => save.id)).toEqual([firstId, firstId])
    expect(h.saves[1]!.version).toBe(0)
  })

  it('texto digitado durante a gravação continua pendente e não é apagado pela resposta', async () => {
    const h = harness()
    h.session.edit({ title: 'T', tags: [], body: 'um' })
    const write = h.session.tick()
    await settle()
    h.session.edit({ title: 'T', tags: [], body: 'um dois' })
    h.respond({ kind: 'saved', id: 'nota-1', version: 0 })
    await write
    const snapshot = h.session.snapshot()
    expect(snapshot.fields.body).toBe('um dois')
    expect(snapshot.status).toBe('pending')
  })

  it('salvar tudo (flush) grava de novo o que mudou durante a escrita', async () => {
    const h = harness()
    h.session.edit({ title: 'T', tags: [], body: 'um' })
    const write = h.session.flush()
    await settle()
    h.session.edit({ title: 'T', tags: [], body: 'um dois' })
    h.respond({ kind: 'saved', id: 'nota-1', version: 0 })
    await settle()
    h.respond({ kind: 'saved', id: 'nota-1', version: 1 })
    await write
    expect(h.saves.map((item) => item.fields.body)).toEqual(['um', 'um dois'])
    expect(h.session.snapshot().status).toBe('saved')
  })

  it('cada gravação leva a revisão que originou a edição', async () => {
    const h = harness({ id: 'n1', version: 7, fields: { title: 'A', tags: [], body: '' } })
    h.session.edit({ title: 'B', tags: [], body: '' })
    const write = h.session.tick()
    await settle()
    expect(h.saves[0]!.version).toBe(7)
    h.respond({ kind: 'saved', id: 'n1', version: 8 })
    await write
  })
})

describe('rascunho de nota: falhas, conflito e lixeira', () => {
  it('falha mostra estado de falha e o próximo ciclo tenta de novo com o mesmo conteúdo', async () => {
    const h = harness()
    h.session.edit({ title: 'T', tags: [], body: 'x' })
    const first = h.session.tick()
    await settle()
    h.respond({ kind: 'failed' })
    await first
    expect(h.session.snapshot().status).toBe('failed')
    const retry = h.session.tick()
    await settle()
    expect(h.saves.at(-1)!.fields.body).toBe('x')
    h.respond({ kind: 'saved', id: 'nota-1', version: 0 })
    await retry
    expect(h.session.snapshot().status).toBe('saved')
  })

  it('conflito para as gravações e mantém o texto local sem sobrescrever', async () => {
    const h = harness({ id: 'n1', version: 2, fields: { title: 'A', tags: [], body: 'base' } })
    h.session.edit({ title: 'A', tags: [], body: 'minha versão' })
    const write = h.session.tick()
    await settle()
    h.respond({ kind: 'conflict' })
    await write
    h.session.edit({ title: 'A', tags: [], body: 'minha versão, mais' })
    await h.session.tick()
    expect(h.saves).toHaveLength(1)
    expect(h.session.snapshot().status).toBe('conflict')
    expect(h.session.snapshot().fields.body).toBe('minha versão, mais')
  })

  it('escolher a versão salva troca o texto e a revisão; cópia vira nota nova sem tocar na original', async () => {
    const h = harness({ id: 'n1', version: 2, fields: { title: 'A', tags: [], body: 'base' } })
    h.session.edit({ title: 'A', tags: [], body: 'minha' })
    const write = h.session.tick()
    await settle()
    h.respond({ kind: 'conflict' })
    await write

    const copy = h.session.detachAsCopy()
    expect(copy.id).not.toBe('n1')
    expect(copy.version).toBeNull()
    expect(copy.synced).toBe(false)
    expect(copy.fields.body).toBe('minha')

    h.session.adoptRemote({ version: 5, fields: { title: 'A', tags: [], body: 'da conta' } })
    expect(h.session.snapshot()).toMatchObject({ version: 5, status: 'saved' })
    expect(h.session.snapshot().fields.body).toBe('da conta')
  })

  it('nota na lixeira para as gravações e não é revivida', async () => {
    const h = harness({ id: 'n1', version: 2, fields: { title: 'A', tags: [], body: 'base' } })
    h.session.edit({ title: 'A', tags: [], body: 'depois' })
    const write = h.session.tick()
    await settle()
    h.respond({ kind: 'trashed' })
    await write
    expect(h.session.snapshot().status).toBe('trashed')
    await h.session.tick()
    await h.session.flush()
    expect(h.saves).toHaveLength(1)
  })

  it('cópia de conflito (synced falso) cria a nota nova na primeira gravação', async () => {
    const h = harness({
      id: 'copia-1',
      version: null,
      fields: { title: 'Cópia', tags: [], body: 'x' },
      synced: false,
    })
    expect(h.session.snapshot().status).toBe('pending')
    const write = h.session.tick()
    await settle()
    expect(h.saves[0]).toMatchObject({ id: 'copia-1', version: null })
    h.respond({ kind: 'saved', id: 'copia-1', version: 0 })
    await write
    expect(h.session.snapshot().status).toBe('saved')
  })

  it('hasContent considera título ou corpo com texto real', () => {
    expect(hasContent(EMPTY)).toBe(false)
    expect(hasContent({ title: '  ', tags: [], body: '' })).toBe(false)
    expect(hasContent({ title: '', tags: [], body: 'x' })).toBe(true)
  })
})

describe('noteSnippet', () => {
  it.each([
    [{ title: 'Viagem', body: '# Mala\n\n- [ ] **Casaco** e [[Pão]]' }, 'Mala Casaco e Pão'],
    [{ title: 'Site', body: '![foto](a.png)\nVer [o site](https://x.pt)' }, 'Ver o site'],
    [{ title: '', body: 'Primeira\n\nSegunda' }, 'Segunda'],
    [{ title: 'Vazia', body: '' }, ''],
  ])('mostra o texto sem marcação: %o', (fields, expected) => {
    expect(noteSnippet(fields)).toBe(expected)
  })
})
