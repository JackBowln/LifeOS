import { describe, expect, it } from 'vitest'
import { MODULES, MODULE_IDS, getModule, isAvailable } from './index'

describe('registro de módulos', () => {
  it('tem um item por ID declarado, sem duplicatas', () => {
    const ids = MODULES.map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect([...ids].sort()).toEqual([...MODULE_IDS].sort())
  })

  it('tem caminhos únicos iniciando por barra e sem espaços', () => {
    const paths = MODULES.map((m) => m.path)
    expect(new Set(paths).size).toBe(paths.length)
    for (const path of paths) {
      expect(path).toMatch(/^\/[a-z0-9-]+$/)
    }
  })

  it('marca como disponível apenas o que tem página real (Fases 0 a 3, parte da 4 e hábitos, foco, carreira, prática, música e finanças da 6 e da 5)', () => {
    // Locais, GitHub, Gmail e o assistente ficam de fora: dependem da configuração de quem publica.
    const available = MODULES.filter(isAvailable)
      .map((m) => m.id)
      .filter((id) => !['locations', 'github', 'gmail', 'assistant'].includes(id))
    expect(available.sort()).toEqual([
      'automations',
      'calendar',
      'career',
      'casa',
      'collections',
      'documents',
      'finance',
      'focus',
      'habits',
      'inbox',
      'mindmaps',
      'music',
      'notes',
      'practice',
      'projects',
      'review',
      'schedule',
      'settings',
      'spaces',
      'studies',
      'tasks',
      'today',
      'travel',
    ])
    for (const module of MODULES.filter((m) => !isAvailable(m))) {
      expect(module.phase, `${module.id} precisa de fase do roteiro`).toBeGreaterThan(0)
    }
  })

  it('localiza módulos pelo ID', () => {
    expect(getModule('today')?.path).toBe('/hoje')
    expect(getModule('inexistente')).toBeUndefined()
  })
})
