import { browserPopupRedirectResolver, type Auth, type PopupRedirectResolver } from 'firebase/auth'

/** Parte interna do SDK, sem tipo público. Se mudar de nome, o login só volta a ser mais lento. */
interface ResolverInternals {
  _initialize?(auth: Auth): Promise<unknown>
}

/**
 * Em celular e no Safari, o SDK espera o apoio da janela do Google (apis.google.com) antes de dizer
 * quem entrou, e nenhuma tela aparece até lá. Aqui ele não segura mais o início (ADR-160).
 */
export function backgroundPopupResolver(): PopupRedirectResolver {
  const Base = browserPopupRedirectResolver as unknown as new () => ResolverInternals
  return class extends Base {
    get _shouldInitProactively(): boolean {
      return false
    }
  } as unknown as PopupRedirectResolver
}

/**
 * Chame ao mostrar um botão do Google: o Safari só abre a janela logo após o toque, e esperar o
 * script nessa hora a bloquearia.
 */
export function preparePopup(auth: Auth): void {
  const { _popupRedirectResolver: resolver } = auth as Auth & {
    _popupRedirectResolver?: ResolverInternals
  }
  // Se falhar (sem internet), o toque no botão tenta de novo e mostra o erro.
  resolver?._initialize?.(auth).catch(() => undefined)
}
