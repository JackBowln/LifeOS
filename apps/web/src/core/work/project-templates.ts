/**
 * Modelos de projeto. Cada modelo cria um projeto e as tarefas listadas, todas em "A fazer".
 * Os modelos são fixos nesta versão; modelos editáveis pelo usuário ficam para depois.
 */
export interface ProjectTemplate {
  id: string
  name: string
  description: string
  tasks: string[]
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'mudanca',
    name: 'Mudança de casa',
    description: 'Organizar a mudança do começo ao fim.',
    tasks: [
      'Pesquisar imóveis',
      'Contratar transporte',
      'Fazer a lista de desapego',
      'Trocar endereço nos cadastros',
      'Limpar o imóvel antigo',
    ],
  },
  {
    id: 'viagem',
    name: 'Viagem',
    description: 'Preparar uma viagem com antecedência.',
    tasks: [
      'Verificar passaporte e documentos',
      'Reservar hospedagem',
      'Comprar passagens',
      'Pesquisar roteiro',
      'Organizar a mala',
    ],
  },
  {
    id: 'lancamento',
    name: 'Lançamento de projeto',
    description: 'Etapas básicas para colocar algo no ar.',
    tasks: [
      'Definir escopo',
      'Montar o cronograma',
      'Preparar material de divulgação',
      'Revisar com a equipe',
      'Publicar e acompanhar',
    ],
  },
]

export function findProjectTemplate(id: string): ProjectTemplate | undefined {
  return PROJECT_TEMPLATES.find((template) => template.id === id)
}
