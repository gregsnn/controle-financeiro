import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Sem `manualChunks`: os chunks automáticos do Vite 8 já separam o que é carregado
// por `import()` (Chart.js via chartLoader, pdf.js/tesseract na captura).
// `scripts/check-bundle.mjs` vigia o tamanho do carregamento inicial no CI.
export default defineConfig({
  base: '/controle-financeiro/',
  plugins: [react()],
  server: {
    port: 3000,
    open: true,
    // API local (npm run server:dev) no mesmo endereço do app, como em produção.
    proxy: { '/api': 'http://localhost:8787' },
  },
});
