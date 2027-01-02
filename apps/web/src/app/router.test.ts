import { describe, expect, it } from 'vitest'
import { buildRoutes } from './router'
import { MODULES } from '@/modules/registry'

describe('rotas', () => {
  const root = buildRoutes().find((route) => route.path === '/')
  const children = root?.children ?? []

  it('cria uma rota para cada módulo do registro', () => {
    for (const module of MODULES) {
      const route = children.find((child) => child.name === module.id)
      expect(route, `rota de ${module.id}`).toBeDefined()
      expect(`/${route?.path}`).toBe(module.path)
    }
  })

  it('redireciona a raiz para Hoje e possui página 404', () => {
    expect(children.find((child) => child.path === '')?.redirect).toBe('/hoje')
    expect(children.some((child) => child.name === 'not-found')).toBe(true)
  })

  it('exige autenticação na área logada e deixa o login apenas para visitantes', () => {
    const routes = buildRoutes()
    expect(root?.meta?.requiresAuth).toBe(true)
    const login = routes.find((route) => route.path === '/entrar')
    expect(login?.meta?.guestOnly).toBe(true)
  })

  it('abre a lista por link sem pedir login', () => {
    const shared = buildRoutes().find((route) => route.path === '/lista')
    expect(shared?.meta).toEqual({ title: 'Lista de compras' })
  })

  it('abre o link do cardápio por e-mail sem pedir login', () => {
    const page = buildRoutes().find((route) => route.path === '/cardapio-email')
    expect(page?.meta).toEqual({ title: 'Cardápio por e-mail' })
  })

  it('possui rota de convite com token', () => {
    const invite = children.find((child) => child.name === 'accept-invite')
    expect(invite?.path).toBe('convite/:token')
  })

  it('usa carregamento preguiçoso para módulos disponíveis', () => {
    const today = children.find((child) => child.name === 'today')
    expect(typeof today?.component).toBe('function')
  })
})
