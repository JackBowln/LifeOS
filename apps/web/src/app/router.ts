import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import AppShell from './AppShell.vue'
import PlannedModulePage from './PlannedModulePage.vue'
import LoginPage from '@/modules/auth/LoginPage.vue'
import { MODULES } from '@/modules/registry'
import { useAuthStore } from '@/core/auth/auth.store'
import { resolveAuthRedirect } from '@/core/auth/guard'

/** Rotas derivadas do registro de módulos. Módulos sem página usam a página "em construção". */
export function buildRoutes(): RouteRecordRaw[] {
  return [
    {
      path: '/entrar',
      name: 'login',
      // Vai no pacote inicial (2 KB): é a primeira tela de quem não entrou.
      component: LoginPage,
      meta: { title: 'Entrar', guestOnly: true },
    },
    {
      // Fora da área com login: quem abre só tem o token, depois do # (ADR-154).
      path: '/lista',
      name: 'shared-list',
      component: () => import('@/modules/casa/SharedListPage.vue'),
      meta: { title: 'Lista de compras' },
    },
    {
      // Link do e-mail para quem não tem conta aceitar ou sair (ADR-171).
      path: '/cardapio-email',
      name: 'menu-email',
      component: () => import('@/modules/casa/MenuEmailPage.vue'),
      meta: { title: 'Cardápio por e-mail' },
    },
    {
      path: '/',
      component: AppShell,
      meta: { requiresAuth: true },
      children: [
        { path: '', redirect: '/hoje' },
        {
          path: 'convite/:token',
          name: 'accept-invite',
          component: () => import('@/modules/spaces/AcceptInvitePage.vue'),
          meta: { title: 'Convite' },
        },
        {
          path: 'integracoes/:provider/callback',
          name: 'integration-callback',
          component: () => import('@/modules/integrations/IntegrationCallbackPage.vue'),
          meta: { title: 'Conexão' },
        },
        {
          path: 'musica/faixa/:trackId',
          name: 'track',
          component: () => import('@/modules/music/TrackPage.vue'),
          meta: { title: 'Música' },
        },
        {
          path: 'musica/:songId',
          name: 'song',
          component: () => import('@/modules/music/SongPage.vue'),
          meta: { title: 'Música' },
        },
        ...MODULES.map<RouteRecordRaw>((module) => ({
          path: module.path.slice(1),
          name: module.id,
          component: module.loader ?? PlannedModulePage,
          props: module.loader ? undefined : { moduleId: module.id },
          meta: { title: module.label },
        })),
        {
          path: ':pathMatch(.*)*',
          name: 'not-found',
          component: () => import('./NotFoundPage.vue'),
          meta: { title: 'Página não encontrada' },
        },
      ],
    },
  ]
}

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: buildRoutes(),
  scrollBehavior(to, from, saved) {
    if (saved) return saved
    if (to.path !== from.path) return { top: 0 }
    return undefined
  },
})

// Guarda de autenticação: aguarda a primeira resposta do Firebase antes de decidir.
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  // A tela começa a baixar junto com a consulta do login, e não depois dela. Falha aparece na navegação.
  for (const { components } of to.matched) {
    const page = components?.default
    if (typeof page === 'function') (page as () => Promise<unknown>)().catch(() => undefined)
  }
  await auth.init()
  const redirect = resolveAuthRedirect({
    requiresAuth: to.matched.some((record) => record.meta.requiresAuth === true),
    guestOnly: to.meta.guestOnly === true,
    gate: auth.gate,
    fullPath: to.fullPath,
  })
  return redirect ?? true
})

// Versão nova publicada com o app aberto: os arquivos da antiga somem e a tela não carrega. Recarregar
// traz a nova (ADR-161). Na primeira navegação não, para nunca repetir sem fim.
let missingFile: unknown
window.addEventListener('vite:preloadError', (event) => {
  missingFile = event.payload
})
router.onError((error, to, from) => {
  const canReload = navigator.onLine || navigator.serviceWorker?.controller
  if (error === missingFile && from.matched.length > 0 && canReload)
    window.location.assign(to.fullPath)
})

router.afterEach((to) => {
  const title = typeof to.meta.title === 'string' ? to.meta.title : undefined
  document.title = title ? `${title} · LifeOS` : 'LifeOS'
})
