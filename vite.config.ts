import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the build runs from any folder of a static host.
  base: './',
  build: {
    target: 'es2023',
    // Rapier carries its WebAssembly inside the bundle.
    chunkSizeWarningLimit: 6000,
  },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
});
