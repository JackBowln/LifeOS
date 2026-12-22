import type { SongLicense } from '@lifeos/contracts'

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
