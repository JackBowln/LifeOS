import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Mesmo apelido de functions/vitest.config.ts.
  resolve: {
    alias: {
      '@lifeos/contracts': fileURLToPath(
        new URL('../../packages/contracts/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    environment: 'node',
    // Cada arquivo usa o emulador com seu próprio projectId e roda em série:
    // clearFirestore() de um arquivo não pode apagar dados semeados por outro.
    fileParallelism: false,
    // Conexões, e-mails, auditoria, servidor MCP e assistente também precisam do emulador do Firestore.
    include: [
      'tests/rules/**/*.test.ts',
      'functions/src/infrastructure/integration-store.test.ts',
      'functions/src/infrastructure/email-store.test.ts',
      'functions/src/infrastructure/firestore-store.test.ts',
      'functions/src/infrastructure/account-store.test.ts',
      'functions/src/endpoints/mcp-server.test.ts',
      'functions/src/infrastructure/assistant-store.test.ts',
    ],
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
})
