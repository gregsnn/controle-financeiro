import { defineConfig } from 'vitest/config';

// Testes do servidor contra um Postgres de verdade (TEST_DATABASE_URL).
export default defineConfig({
  test: {
    root: new URL('.', import.meta.url).pathname,
    environment: 'node',
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/globalSetup.ts'],
    fileParallelism: false,
  },
});
