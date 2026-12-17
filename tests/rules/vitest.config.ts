import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    // Cada arquivo usa o emulador com seu próprio projectId e roda em série:
    // clearFirestore() de um arquivo não pode apagar dados semeados por outro.
    fileParallelism: false,
    include: ['tests/rules/**/*.test.ts'],
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
})
