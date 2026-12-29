import { mount, RouterLinkStub } from '@vue/test-utils'
import { expect, it } from 'vitest'
import PlannedModulePage from './PlannedModulePage.vue'

it('módulo sem página mostra a fase, sem dados de exemplo', () => {
  const page = mount(PlannedModulePage, {
    props: { moduleId: 'assistant' },
    global: { stubs: { RouterLink: RouterLinkStub } },
  })
  expect(page.get('h2').text()).toBe('Ainda não disponível')
  expect(page.text()).toContain('Fase 7')
})
