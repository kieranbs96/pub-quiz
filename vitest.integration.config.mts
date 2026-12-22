import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Runs against the approved Neon development branch only. Never point this at production.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('.', import.meta.url)),
      'server-only': fileURLToPath(new URL('./node_modules/server-only/empty.js', import.meta.url)),
    },
  },
  test: {
    include: ['tests/integration/**/*.test.ts'],
    testTimeout: 30_000,
    fileParallelism: false,
    coverage: {
      provider: 'v8',
      include: [
        'src/rooms/store.ts',
        'src/play/store.ts',
        'src/play/read.ts',
        'src/play/marking-store.ts',
        'src/play/finale-store.ts',
      ],
      thresholds: { branches: 80, functions: 80, lines: 80, statements: 80 },
    },
  },
})
