import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages project site serves under /<repo>/
  base: '/8ballAI/',
  server: {
    port: 3000,
    open: true,
  },
  build: {
    target: 'es2022',
  },
});
