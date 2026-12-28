import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  // GitHub Pages project site is served under /8ballAI/ — only apply that
  // base during the production build so `npm run dev` keeps working at /.
  base: command === 'build' ? '/8ballAI/' : '/',
  server: {
    port: 3000,
    open: true,
  },
  build: {
    target: 'es2022',
  },
}));
