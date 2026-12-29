import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

// A extensão usa a mesma configuração pública do site (apps/web/.env).
const envDir = fileURLToPath(new URL('../apps/web', import.meta.url))

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, envDir)
  if (
    command === 'build' &&
    env.VITE_USE_FIREBASE_EMULATORS !== 'true' &&
    !(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID)
  )
    throw new Error('Preencha VITE_FIREBASE_* em apps/web/.env antes de gerar a extensão.')

  return {
    envDir,
    plugins: [vue(), tailwindcss()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('../apps/web/src', import.meta.url)) },
    },
    build: { rollupOptions: { input: 'popup.html' } },
  }
})
