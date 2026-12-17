/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_NAME?: string
  readonly VITE_DEFAULT_LOCALE?: string
  readonly VITE_DEFAULT_TIMEZONE?: string
  readonly VITE_DEFAULT_CURRENCY?: string
  readonly VITE_USE_FIREBASE_EMULATORS?: string
}
