// Aplica o tema antes da primeira pintura (evita flash). Lê apenas a preferência local.
// Arquivo próprio, e não script inline, para a CSP não precisar de hash (ADR-081).
;(function () {
  try {
    var raw = localStorage.getItem('lifeos.preferences.v1')
    var theme = raw ? JSON.parse(raw).theme : 'system'
    var dark =
      theme === 'dark' ||
      (theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  } catch (e) {
    /* preferências corrompidas: segue com o padrão do sistema */
  }
})()
