import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the build runs from any folder of a static host.
  base: './',
  build: { target: 'es2023', chunkSizeWarningLimit: 4000 },
  test: { include: ['tests/**/*.test.ts'] },
});
