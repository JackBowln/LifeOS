import { onCall } from 'firebase-functions/v2/https'
import { SongChordsInputSchema } from '@lifeos/contracts'
import { findSongChords } from '../application/song-chords.service'
import { readChordsFile } from '../infrastructure/song-chords-store'
import { parseInput, REGION, requireCaller, run } from './callables'

/** Acordes de uma faixa do Spotify. A lista de contas fica no .env do projeto, fora do Git (ADR-156). */
export const songChords = onCall({ region: REGION }, (request) => {
  const { uid } = requireCaller(request)
  const { trackId } = parseInput(SongChordsInputSchema, request.data)
  const allowedUids = process.env['CHORDS_ALLOWED_UIDS'] ?? ''
  return run('songChords', () =>
    findSongChords({ allowedUids, readFile: readChordsFile }, uid, trackId),
  )
})
