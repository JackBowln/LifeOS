import { describe, expect, it } from 'vitest'
import { isInList, listNames, withList } from './songs.logic'

describe('listas de músicas (LIFE-36)', () => {
  const songs = [{ lists: ['Violão', 'Churrasco'] }, { lists: ['churrasco'] }, { lists: [] }]

  it('mostra cada lista uma vez, em ordem alfabética', () => {
    expect(listNames(songs)).toEqual(['Churrasco', 'Violão'])
    expect(isInList(songs[1]!, 'Churrasco')).toBe(true)
    expect(isInList(songs[2]!, 'Churrasco')).toBe(false)
  })

  it('usa a grafia da lista que já existe e não repete a lista na música', () => {
    expect(withList({ lists: [] }, 'violao', listNames(songs))).toEqual(['Violão'])
    expect(withList({ lists: ['Violão'] }, 'VIOLÃO', listNames(songs))).toEqual(['Violão'])
    expect(withList({ lists: ['Violão'] }, 'Estudo', listNames(songs))).toEqual([
      'Violão',
      'Estudo',
    ])
  })
})
