import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Mesmo alias do tsconfig: o pacote de contratos é consumido pelo código-fonte.
// Não usamos a dependência "workspace:" no package.json: o Cloud Build não a resolve no deploy.
export default defineConfig({
  resolve: {
    alias: {
      '@lifeos/contracts': fileURLToPath(
        new URL('../packages/contracts/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
