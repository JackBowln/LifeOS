import { searchKeyOf, type Song, type SongLicense } from '@lifeos/contracts'

export const LICENSE_LABEL: Record<SongLicense, string> = {
  desconhecida: 'Não sei',
  propria: 'Feita por mim',
  livre: 'Licença livre',
  'dominio-publico': 'Domínio público',
  protegida: 'Protegida, só para uso pessoal',
}

/** Duração em minutos e segundos: 245 vira "4:05". */
export function durationText(seconds: number): string {
  const total = Math.round(seconds)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/** Nomes das listas em uso, em ordem alfabética, sem repetir por maiúscula ou acento. */
export function listNames(songs: readonly Pick<Song, 'lists'>[]): string[] {
  const names = new Map<string, string>()
  for (const name of songs.flatMap((song) => song.lists)) {
    const key = searchKeyOf(name)
    if (!names.has(key)) names.set(key, name)
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

export function isInList(song: Pick<Song, 'lists'>, name: string): boolean {
  return song.lists.some((item) => searchKeyOf(item) === searchKeyOf(name))
}

/** Listas da música com `name`. Se a lista já existe com outra grafia, usa a que existe. */
export function withList(
  song: Pick<Song, 'lists'>,
  name: string,
  existing: readonly string[],
): string[] {
  if (isInList(song, name)) return song.lists
  return [...song.lists, existing.find((item) => searchKeyOf(item) === searchKeyOf(name)) ?? name]
}
