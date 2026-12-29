import type { Server } from 'node:http';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import { attachMultiplayer } from './server/multiplayer.ts';
import { addTag } from './server/page.ts';
import { handleSurvey } from './server/survey.ts';

/**
 * Runs the multiplayer inside the development server. The build is for playing
 * alone, unless MULTIPLAYER_URL has the address of a server.
 */
function multiplayer(): Plugin {
  let url: string | undefined = process.env['MULTIPLAYER_URL'];
  return {
    name: 'terra-rasgada:multiplayer',
    configureServer(server) {
      if (!server.httpServer || process.env['VITEST']) return;
      attachMultiplayer(server.httpServer as Server);
      url = '/multiplayer';
    },
    transformIndexHtml: (html) => (url ? addTag(html, url) : html),
  };
}

/** Page to fill in the records of the buildings: /fichas.html, only in development. Its API is elsewhere, because a route also matches what comes after a dot. */
const survey = (): Plugin => ({
  name: 'terra-rasgada:survey',
  configureServer(server) {
    server.middlewares.use('/api/fichas', (request, response) => void handleSurvey(request, response));
  },
});

export default defineConfig({
  plugins: [multiplayer(), survey()],
  // Relative paths, so the build runs from any folder of a static host.
  base: './',
  build: {
    target: 'es2023',
    // Rapier carries its WebAssembly inside the bundle.
    chunkSizeWarningLimit: 6000,
  },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
});
