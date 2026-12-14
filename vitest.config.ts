import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Sem @types/node no projeto: declara só o que é usado aqui.
declare const process: { env: Record<string, string | undefined> };

// Testes rodam no fuso do usuário (BRT) para pegar bugs de UTC × local.
process.env.TZ = 'America/Sao_Paulo';

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: ['react', 'react-dom'],
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
    },
  },
});
