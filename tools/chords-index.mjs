/**
 * Gera o índice privado de acordes (ADR-156) a partir do CSV do Chordonomicon, baixado à parte:
 *
 *   node tools/chords-index.mjs chordonomicon_v2.csv pasta-de-saida
 *
 * A saída vai para `private/chords/v1/` no Storage. CSV e índice nunca entram no repositório: a base
 * é de uso não comercial (CC BY-NC 4.0). O texto dos acordes fica como veio; quem converte é a função.
 */
import { createHash } from 'node:crypto'
import { createReadStream, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { gzipSync } from 'node:zlib'

const [source, target] = process.argv.slice(2)
if (!source || !target) throw new Error('Informe o CSV e a pasta de saída.')
mkdirSync(target, { recursive: true })
if (readdirSync(target).length) throw new Error('A pasta de saída precisa estar vazia.')

const hash = createHash('sha256')
const stream = createReadStream(source)
stream.on('data', (chunk) => hash.update(chunk))

const countOf = (chords) => chords.split(' ').filter((token) => token && token[0] !== '<').length
/** Prefixo → faixa → acordes. */
const files = new Map()
let header = true
let songs = 0
for await (const line of createInterface({ input: stream, crlfDelay: Infinity })) {
  if (header) {
    header = false
    if (!/^id,chords,.*,spotify_song_id,spotify_artist_id$/.test(line)) {
      throw new Error('Colunas inesperadas no CSV.')
    }
    continue
  }
  // As duas primeiras e as duas últimas colunas não têm vírgula; os gêneros, no meio, podem ter.
  const columns = line.split(',')
  const id = columns.at(-2)
  const chords = columns[1]
  if (!/^[A-Za-z0-9]{22}$/.test(id) || !countOf(chords)) continue
  const name = Buffer.from(id.slice(0, 2)).toString('hex')
  if (!files.has(name)) files.set(name, {})
  const file = files.get(name)
  // Identificador repetido: fica a versão com mais acordes.
  if (!file[id]) songs += 1
  if (!file[id] || countOf(chords) > countOf(file[id])) file[id] = chords
}

let bytes = 0
for (const [name, file] of files) {
  const content = gzipSync(JSON.stringify(file))
  bytes += content.length
  writeFileSync(join(target, `${name}.json.gz`), content)
}
console.log(`${songs} faixas em ${files.size} arquivos, ${(bytes / 1e6).toFixed(1)} MB`)
console.log(`SHA-256 da origem: ${hash.digest('hex')}`)
