/**
 * Backup e restauração do LifeOS: Firestore, contas e arquivos. Procedimento em docs/BACKUP.md.
 *
 *   node tools/backup.mjs salvar    [--projeto ID --bucket NOME] [--destino PASTA]
 *   node tools/backup.mjs restaurar PASTA [--projeto ID --bucket NOME --confirmo ID]
 *   node tools/backup.mjs conferir  PASTA
 *
 * Sem --projeto, usa os emuladores locais. Restaurar só escreve em destino vazio.
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const root = resolve(import.meta.dirname, '..')
const load = createRequire(join(root, 'functions/package.json'))
const { initializeApp } = load('firebase-admin/app')
const { getAuth } = load('firebase-admin/auth')
const { getFirestore } = load('firebase-admin/firestore')
const { getStorage } = load('firebase-admin/storage')

const FORMAT = 1
const DEMO = 'demo-lifeos'
/** Tokens de integração, pausas pedidas pelos serviços e o status das conexões: ficam de fora, e a pessoa conecta de novo. */
const SKIPPED =
  /^(integrationSecrets|integrationPending|integrationPauses)$|^users\/[^/]+\/integrations$/

function fail(message) {
  throw new Error(message)
}

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    projeto: { type: 'string' },
    bucket: { type: 'string' },
    destino: { type: 'string' },
    confirmo: { type: 'string' },
  },
})

function connect() {
  const project = options.projeto ?? DEMO
  if (options.projeto) {
    if (!options.bucket) fail('Informe --bucket junto com --projeto.')
    for (const name of [
      'FIRESTORE_EMULATOR_HOST',
      'FIREBASE_AUTH_EMULATOR_HOST',
      'FIREBASE_STORAGE_EMULATOR_HOST',
    ]) {
      if (process.env[name]) fail(`${name} está definida: isso misturaria emulador e projeto real.`)
    }
  } else {
    process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
    process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099'
    process.env.FIREBASE_STORAGE_EMULATOR_HOST ??= '127.0.0.1:9199'
  }
  const app = initializeApp({
    projectId: project,
    storageBucket: options.bucket ?? `${DEMO}.appspot.com`,
  })
  return {
    project,
    db: getFirestore(app),
    auth: getAuth(app),
    bucket: getStorage(app).bucket(),
  }
}

// ---------- Leitura ----------

/** Só dados que o JSON guarda sem perda. Outro tipo para o backup em vez de sumir em silêncio. */
function plain(value, path) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (Array.isArray(value)) return value.map((item) => plain(item, path))
  if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, plain(value[key], path)]),
    )
  }
  return fail(`Tipo de dado não suportado em ${path}. O backup não foi concluído.`)
}

/** shortcut: um documento por vez; paralelizar quando o backup passar de alguns minutos. */
async function readDocuments(db) {
  const documents = []
  async function visit(collection) {
    if (SKIPPED.test(collection.path)) return
    // listDocuments inclui documentos que não existem mas têm subcoleções, como users/{uid}.
    const refs = await collection.listDocuments()
    const snaps = refs.length ? await db.getAll(...refs) : []
    for (const snap of snaps) {
      const { path } = snap.ref
      if (snap.exists) documents.push({ path, data: plain(snap.data(), path) })
      for (const child of await snap.ref.listCollections()) await visit(child)
    }
  }
  for (const collection of await db.listCollections()) await visit(collection)
  return documents.sort((a, b) => (a.path < b.path ? -1 : 1))
}

/** Sem a senha: quem entra por senha pede uma nova. Quem entra pelo Google não percebe diferença. */
async function readUsers(auth) {
  const users = []
  let page
  do {
    const result = await auth.listUsers(1000, page)
    page = result.pageToken
    for (const user of result.users) {
      users.push(
        JSON.parse(
          JSON.stringify({
            uid: user.uid,
            email: user.email,
            emailVerified: user.emailVerified,
            displayName: user.displayName,
            photoURL: user.photoURL,
            disabled: user.disabled,
            customClaims: user.customClaims,
            providerData: user.providerData
              .filter((provider) => provider.providerId !== 'password')
              .map(({ uid, providerId, email, displayName, photoURL }) => ({
                uid,
                providerId,
                email,
                displayName,
                photoURL,
              })),
          }),
        ),
      )
    }
  } while (page)
  return users.sort((a, b) => (a.uid < b.uid ? -1 : 1))
}

const sha256 = (content) => createHash('sha256').update(content).digest('hex')

/** Entrega cada arquivo do bucket, um de cada vez, para não juntar tudo na memória. */
async function readFiles(bucket, onFile) {
  const files = []
  const [list] = await bucket.getFiles()
  for (const file of list.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const [content] = await file.download()
    const [metadata] = await file.getMetadata()
    const entry = {
      name: file.name,
      contentType: metadata.contentType ?? 'application/octet-stream',
      sha256: sha256(content),
    }
    await onFile?.(entry, content)
    files.push(entry)
  }
  return files
}

// ---------- Pasta do backup ----------

const NAMES = ['firestore.json', 'contas.json', 'arquivos.json']
const PRIVATE = { mode: 0o600, flag: 'wx' }

async function save() {
  const source = connect()
  const base = resolve(options.destino ?? join(homedir(), 'Documents/lifeos-backups'))
  const inside = relative(root, base)
  if (!inside.startsWith('..') && !isAbsolute(inside)) {
    fail('O destino não pode ficar dentro do repositório, que é público.')
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const folder = join(base, `${source.project}-${stamp}`)
  await mkdir(join(folder, 'arquivos'), { recursive: true, mode: 0o700 })

  const content = [
    await readDocuments(source.db),
    await readUsers(source.auth),
    // O nome no disco é o hash: o nome original pode ter barras.
    await readFiles(source.bucket, async (entry, bytes) => {
      await writeFile(join(folder, 'arquivos', entry.sha256), bytes, { mode: 0o600 })
    }),
  ]
  const hashes = {}
  for (const [index, name] of NAMES.entries()) {
    const text = JSON.stringify(content[index], null, 1)
    hashes[name] = sha256(text)
    await writeFile(join(folder, name), text, PRIVATE)
  }
  // Por último: pasta sem manifesto é backup interrompido, e restaurar a recusa.
  const manifest = {
    formato: FORMAT,
    projeto: source.project,
    criadoEm: new Date().toISOString(),
    documentos: content[0].length,
    contas: content[1].length,
    arquivos: content[2].length,
    sha256: hashes,
  }
  await writeFile(join(folder, 'manifesto.json'), JSON.stringify(manifest, null, 2), PRIVATE)
  await open(folder)
  report('Backup salvo e conferido', manifest)
  console.log(folder)
}

/** Lê a pasta e confere tudo contra o manifesto antes de alguém confiar nela. */
async function open(folder) {
  if (!folder) fail('Informe a pasta do backup.')
  const manifest = await readFile(join(folder, 'manifesto.json'), 'utf8').then(JSON.parse, () =>
    fail('Sem manifesto.json: a pasta não é um backup ou ele foi interrompido.'),
  )
  if (manifest.formato !== FORMAT) fail(`Formato de backup desconhecido: ${manifest.formato}.`)
  const content = []
  for (const name of NAMES) {
    const text = await readFile(join(folder, name), 'utf8')
    if (sha256(text) !== manifest.sha256[name]) fail(`${name} foi alterado ou está corrompido.`)
    content.push(JSON.parse(text))
  }
  const [documents, users, files] = content
  const present = new Set(await readdir(join(folder, 'arquivos')))
  for (const file of files) {
    const intact =
      present.has(file.sha256) &&
      sha256(await readFile(join(folder, 'arquivos', file.sha256))) === file.sha256
    if (!intact) fail(`O arquivo ${file.name} falta no backup ou está corrompido.`)
  }
  return { manifest, documents, users, files }
}

function report(title, { projeto, criadoEm, documentos, contas, arquivos }) {
  console.log(
    `${title}: ${documentos} documentos, ${contas} contas e ${arquivos} arquivos (${projeto}, ${criadoEm}).`,
  )
}

// ---------- Restauração ----------

async function restore(folder) {
  const backup = await open(folder)
  if (options.projeto && options.confirmo !== options.projeto) {
    fail(`Para escrever no projeto real, repita o nome: --confirmo ${options.projeto}`)
  }
  const target = connect()
  const [collections, { users }, [files]] = await Promise.all([
    target.db.listCollections(),
    target.auth.listUsers(1),
    target.bucket.getFiles({ maxResults: 1 }),
  ])
  if (collections.length || users.length || files.length) {
    fail(`O destino ${target.project} não está vazio. Nada foi alterado.`)
  }

  // Contas primeiro: sem elas ninguém lê os dados. Os ids são os mesmos.
  for (let i = 0; i < backup.users.length; i += 1000) {
    const { errors } = await target.auth.importUsers(backup.users.slice(i, i + 1000))
    if (errors.length) fail(`${errors.length} contas não foram importadas: ${errors[0].error}`)
  }
  const writer = target.db.bulkWriter()
  const writes = backup.documents.map(({ path, data }) => writer.create(target.db.doc(path), data))
  await Promise.all([...writes, writer.close()])
  for (const { name, contentType, sha256: hash } of backup.files) {
    await target.bucket
      .file(name)
      .save(await readFile(join(folder, 'arquivos', hash)), { contentType, resumable: false })
  }

  const restored = [
    await readDocuments(target.db),
    await readUsers(target.auth),
    await readFiles(target.bucket),
  ]
  const expected = [backup.documents, backup.users, backup.files]
  for (const [index, name] of NAMES.entries()) {
    if (JSON.stringify(restored[index]) !== JSON.stringify(expected[index])) {
      fail(`Restauração incompleta: ${name} difere do backup. Não use este destino.`)
    }
  }
  report(`Restaurado em ${target.project} e conferido`, backup.manifest)
}

const [command, folder] = positionals
try {
  if (command === 'salvar') await save()
  else if (command === 'restaurar') await restore(folder)
  else if (command === 'conferir') report('Backup íntegro', (await open(folder)).manifest)
  else fail('Use: salvar, restaurar PASTA ou conferir PASTA. Veja docs/BACKUP.md.')
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
