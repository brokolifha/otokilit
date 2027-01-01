import { defineConfig } from 'vite';
import { resolve } from 'node:path';
export default defineConfig({
  root: import.meta.dirname,
  build: { outDir: '../dist', emptyOutDir: true, rolldownOptions: { input: { site: resolve(import.meta.dirname, 'index.html'), panel: resolve(import.meta.dirname, 'yonetim.html') } } },
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
