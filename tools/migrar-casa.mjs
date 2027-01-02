/**
 * Ensaio da migração da Casa 6 para o LifeOS, só nos emuladores (LIFE-64). Ver docs/CASA_PARIDADE.md.
 *
 *   node tools/migrar-casa.mjs importar BACKUP.json [--espaco ID --conta UID] [--relatorio ARQUIVO]
 *   node tools/migrar-casa.mjs desfazer BACKUP.json [--espaco ID --conta UID]
 *
 * O terminal mostra só contagens: nomes e valores vão para o relatório, fora do repositório.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import { build } from 'esbuild'

const root = resolve(import.meta.dirname, '..')
const load = createRequire(join(root, 'functions/package.json'))
const { initializeApp } = load('firebase-admin/app')
const { getFirestore } = load('firebase-admin/firestore')

function fail(message) {
  throw new Error(message)
}

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    espaco: { type: 'string', default: 'ensaio-casa' },
    conta: { type: 'string', default: 'ensaio' },
    relatorio: { type: 'string' },
  },
})

/** Não há opção de projeto real: a migração de produção precisa de autorização e de outro passo. */
function connect() {
  process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
  if (!/^(127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST))
    fail('FIRESTORE_EMULATOR_HOST não é deste computador. Esta ferramenta só escreve no emulador.')
  return getFirestore(initializeApp({ projectId: 'demo-lifeos' }))
}

/** A conversão é a mesma dos testes, em TypeScript: compila na hora. */
async function loadMigration() {
  const { outputFiles } = await build({
    entryPoints: [join(root, 'functions/src/domain/casa-migration.ts')],
    alias: { '@lifeos/contracts': join(root, 'packages/contracts/src/index.ts') },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  })
  return import(
    `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
  )
}

const [command, file] = positionals
try {
  if (!['importar', 'desfazer'].includes(command) || !file)
    fail('Use: importar BACKUP.json ou desfazer BACKUP.json. Veja docs/CASA_PARIDADE.md.')
  const report = options.relatorio && resolve(options.relatorio)
  if (report) {
    const inside = relative(root, report)
    if (!inside.startsWith('..') && !isAbsolute(inside))
      fail('O relatório tem nomes e valores: não pode ficar no repositório, que é público.')
  }
  const db = connect()
  const { compareMigration, planMigration, readOldBackup } = await loadMigration()
  const backup = readOldBackup(JSON.parse(await readFile(file, 'utf8')))
  const { docs, blocked, notes } = planMigration(backup, options.espaco, options.conta)
  const space = db.collection('workspaces').doc(options.espaco)
  const refs = docs.map(({ collection, id }) => space.collection(collection).doc(id))
  const current = refs.length ? await db.getAll(...refs) : []
  const equal = (index) => isDeepStrictEqual(current[index].data(), docs[index].data)

  const missing = docs.filter((_, index) => !current[index].exists)
  // O que alguém mudou depois de importar nunca é sobrescrito nem apagado.
  const changed = docs.filter((_, index) => current[index].exists && !equal(index))
  const same = docs.length - missing.length - changed.length
  const writer = db.bulkWriter()
  const writes =
    command === 'importar'
      ? missing.map(({ collection, id, data }) =>
          writer.create(space.collection(collection).doc(id), data),
        )
      : refs
          .filter((_, index) => current[index].exists && equal(index))
          .map((ref) => writer.delete(ref))
  await Promise.all([...writes, writer.close()])

  if (command === 'desfazer') {
    console.log(`Apagados: ${same}. Mantidos porque mudaram depois: ${changed.length}.`)
  } else {
    // Relê do banco só o que veio da origem: o espaço pode ter outros registros.
    const stored = {}
    for (const snap of refs.length ? await db.getAll(...refs) : [])
      (stored[snap.ref.parent.id] ??= []).push(snap.data())
    const checks = compareMigration(backup, stored)
    const different = checks.filter(({ before, after }) => before !== after)
    if (report)
      await writeFile(
        report,
        JSON.stringify(
          { geradoEm: new Date().toISOString(), blocked, notes, changed, checks },
          null,
          2,
        ),
        { mode: 0o600 },
      )
    console.log(
      [
        `Novos: ${missing.length}. Já importados: ${same}. Mudaram no destino: ${changed.length}.`,
        `Comparações: ${checks.length}. Diferenças: ${different.length}.`,
        `Impedimentos: ${blocked.length}. Avisos: ${notes.length}.`,
      ].join('\n'),
    )
    if (different.length || blocked.length || changed.length) {
      console.log('A migração está BLOQUEADA até cada diferença ser explicada.')
      process.exitCode = 2
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
