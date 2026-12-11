import { defineConfig } from 'vitest/config';

// `base: './'` makes the production build work from any sub-folder
// (GitHub Pages, itch.io, or simply a static server serving dist/).
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
